import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rm } from "node:fs/promises";
import { USWDS_SOURCE_ROOT, USWDS_SOURCE_REF_OVERRIDE } from "../config.js";

const execFileAsync = promisify(execFile);

/** Thrown when a path doesn't exist in the USWDS source tree at the resolved ref. */
export class SourceFileNotFoundError extends Error {}

const STABLE_VERSION_TAG = /^v\d+\.\d+\.\d+$/;

function assertRelativePath(relPath: string): void {
  if (path.isAbsolute(relPath) || relPath.split("/").some((seg) => seg === "..")) {
    throw new Error(
      `Invalid path "${relPath}": must be a relative path within the USWDS repo, without "..".`,
    );
  }
}

async function git(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", USWDS_SOURCE_ROOT, ...args], {
      maxBuffer: 64 * 1024 * 1024,
    });
    return stdout;
  } catch (err) {
    const e = err as { code?: number; stderr?: string };
    throw Object.assign(new Error(e.stderr?.trim() || String(err)), { code: e.code });
  }
}

/**
 * Find the most recent stable release tag (vX.Y.Z, no pre-release suffix) in
 * USWDS_SOURCE_ROOT. Tags are repo-wide refs, so this is independent of
 * whatever branch happens to be checked out.
 */
async function resolveLatestVersionTag(): Promise<string> {
  const out = await git(["tag", "--list", "v*", "--sort=-version:refname"]);
  const tag = out.split("\n").find((t) => STABLE_VERSION_TAG.test(t));
  if (!tag) {
    throw new Error(
      `No stable version tags (vX.Y.Z) found in USWDS_SOURCE_ROOT (${USWDS_SOURCE_ROOT}). ` +
        `Run \`git fetch --tags\` there, or set USWDS_SOURCE_REF to pin a specific ref.`,
    );
  }
  return tag;
}

let cachedRef: Promise<string> | undefined;

/**
 * The git ref source tools read from for the lifetime of this process.
 * Uses USWDS_SOURCE_REF if set (pin to a specific tag/branch/commit);
 * otherwise resolves to the most recent stable release tag, so the server
 * tracks new USWDS releases automatically as new tags are fetched.
 */
export function getSourceRef(): Promise<string> {
  if (!cachedRef) {
    cachedRef = USWDS_SOURCE_REF_OVERRIDE
      ? Promise.resolve(USWDS_SOURCE_REF_OVERRIDE)
      : resolveLatestVersionTag();
  }
  return cachedRef;
}

let cachedCommit: string | undefined;

/** Resolve the active source ref to a commit SHA. */
export async function resolveSourceCommit(): Promise<string> {
  if (!cachedCommit) {
    const ref = await getSourceRef();
    cachedCommit = (await git(["rev-parse", `${ref}^{commit}`])).trim();
  }
  return cachedCommit;
}

/** Read a file's content as it exists at the active source ref. */
export async function readSourceFile(relPath: string): Promise<string> {
  assertRelativePath(relPath);
  const ref = await getSourceRef();
  try {
    return await git(["show", `${ref}:${relPath}`]);
  } catch {
    throw new SourceFileNotFoundError(`"${relPath}" not found in USWDS source at ${ref}.`);
  }
}

/** List immediate entries (files and directories) of a directory at the active source ref. Omit relPath for the repo root. */
export async function listSourceEntries(relPath?: string): Promise<string[]> {
  if (relPath) assertRelativePath(relPath);
  const ref = await getSourceRef();
  const target = relPath ? `${ref}:${relPath}` : ref;
  try {
    const out = await git(["ls-tree", "--name-only", target]);
    return out.split("\n").filter(Boolean);
  } catch {
    throw new SourceFileNotFoundError(`"${relPath}" not found in USWDS source at ${ref}.`);
  }
}

/** Recursively list all file paths under a directory at the active source ref. */
export async function listSourceFiles(relPath: string): Promise<string[]> {
  assertRelativePath(relPath);
  const ref = await getSourceRef();
  const out = await git(["ls-tree", "-r", "--name-only", ref, "--", relPath]);
  return out.split("\n").filter(Boolean);
}

export interface SourceMatch {
  file: string;
  line: number;
  text: string;
}

/** Search file contents at the active source ref using `git grep`. */
export async function searchSource(
  query: string,
  relPath?: string,
  ignoreCase = true,
): Promise<SourceMatch[]> {
  const ref = await getSourceRef();
  const args = ["grep", "-n", "-I", "--no-color"];
  if (ignoreCase) args.push("-i");
  args.push("-e", query, ref);
  if (relPath) {
    assertRelativePath(relPath);
    args.push("--", relPath);
  }

  let out: string;
  try {
    out = await git(args);
  } catch (err) {
    if ((err as { code?: number }).code === 1) return []; // no matches
    throw err;
  }

  const prefix = `${ref}:`;
  return out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const rest = line.slice(prefix.length);
      const fileEnd = rest.indexOf(":");
      const lineEnd = rest.indexOf(":", fileEnd + 1);
      return {
        file: rest.slice(0, fileEnd),
        line: Number(rest.slice(fileEnd + 1, lineEnd)),
        text: rest.slice(lineEnd + 1),
      };
    });
}

/** Resolve any ref (tag, branch, or commit) in the USWDS source repo to a commit SHA. */
export async function resolveCommit(ref: string): Promise<string> {
  return (await git(["rev-parse", `${ref}^{commit}`])).trim();
}

/**
 * Extract `relPaths` at `ref` into `dest` (`git archive | tar -x`), so tools that need a real
 * file tree, such as twig's filesystem loader with its relative includes, can read it.
 * `dest` must exist; it should be an empty temp directory.
 */
export async function materializeTree(
  ref: string,
  relPaths: string[],
  dest: string,
): Promise<void> {
  relPaths.forEach(assertRelativePath);
  const archive = path.join(dest, ".archive.tar");
  await git(["archive", "--format=tar", "-o", archive, ref, "--", ...relPaths]);
  await execFileAsync("tar", ["-xf", archive, "-C", dest]);
  await rm(archive);
}

/**
 * Paths under `relPath` that differ between two refs, sorted. Renames are not detected
 * (`--no-renames`), so a moved file lists both its old and new path; otherwise a spec citing the
 * old path would never be flagged.
 */
export async function changedFiles(from: string, to: string, relPath: string): Promise<string[]> {
  assertRelativePath(relPath);
  const out = await git(["diff", "--name-only", "--no-renames", from, to, "--", relPath]);
  return out.split("\n").filter(Boolean).sort();
}
