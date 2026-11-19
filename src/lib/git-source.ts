import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rm } from "node:fs/promises";
import { USWDS_SOURCE_ROOT, USWDS_SOURCE_REF_OVERRIDE } from "../config.js";
import { memo } from "./memo.js";

const execFileAsync = promisify(execFile);

/** Thrown when a path doesn't exist in the USWDS source tree at the resolved ref. */
export class SourceFileNotFoundError extends Error {}

const STABLE_VERSION_TAG = /^v\d+\.\d+\.\d+$/;

/** Upper bound on one git call. A search regex with backreferences can otherwise backtrack without bound. */
const GIT_TIMEOUT_MS = 10_000;

function assertRelativePath(relPath: string): void {
  if (path.isAbsolute(relPath) || relPath.split("/").some((seg) => seg === "..")) {
    throw new Error(
      `Invalid path "${relPath}": must be a relative path within the USWDS repo, without "..".`,
    );
  }
}

/**
 * Run git in USWDS_SOURCE_ROOT and return stdout.
 *
 * @param timeoutMs - Kill git (SIGKILL, so it can't outlive the call) after this long.
 * @throws Error with git's stderr as the message and its exit `code`, or a "timed out" error
 *   flagged `timedOut: true`.
 */
async function git(args: string[], timeoutMs = GIT_TIMEOUT_MS): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", USWDS_SOURCE_ROOT, ...args], {
      maxBuffer: 64 * 1024 * 1024,
      timeout: timeoutMs,
      killSignal: "SIGKILL",
    });
    return stdout;
  } catch (err) {
    const e = err as { code?: number; stderr?: string; killed?: boolean };
    if (e.killed) {
      const timeout = new Error(`git ${args[0]} timed out after ${timeoutMs} ms.`, { cause: err });
      throw Object.assign(timeout, { timedOut: true });
    }
    throw Object.assign(new Error(e.stderr?.trim() || String(err)), { code: e.code });
  }
}

/** Whether `err` is git() giving up on a call that ran past its timeout. */
function isTimedOut(err: unknown): boolean {
  return (err as { timedOut?: boolean }).timedOut === true;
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

// One key, but memo() rather than a plain variable: it forgets a rejection, so a failed lookup
// isn't replayed for the life of the process.
const refCache = new Map<string, Promise<string>>();

/**
 * The git ref source tools read from for the lifetime of this process.
 * Uses USWDS_SOURCE_REF if set (pin to a specific tag/branch/commit);
 * otherwise resolves to the most recent stable release tag, so the server
 * tracks new USWDS releases automatically as new tags are fetched.
 * A failed lookup isn't cached, so a later `git fetch --tags` takes effect without a restart.
 */
export function getSourceRef(): Promise<string> {
  return memo(refCache, "ref", () =>
    USWDS_SOURCE_REF_OVERRIDE
      ? Promise.resolve(USWDS_SOURCE_REF_OVERRIDE)
      : resolveLatestVersionTag(),
  );
}

/**
 * The active source ref, or null when the source repo can't be read. For tools that serve
 * uswds-site docs and report the ref only as metadata, so they keep working without the repo.
 * Failures aren't cached, so without the repo each call retries the lookup: one failing `git tag`,
 * which returns in a few milliseconds.
 */
export function getSourceRefOrNull(): Promise<string | null> {
  return getSourceRef().catch(() => null);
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
  } catch (err) {
    if (isTimedOut(err)) throw err;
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
  } catch (err) {
    if (isTimedOut(err)) throw err;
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

/**
 * Search file contents at the active source ref using `git grep` (basic regex).
 *
 * @param timeoutMs - Give up after this long; a pattern with backreferences can backtrack without bound.
 * @returns Every match, or `[]` when nothing matches.
 * @throws Error when git fails or the search times out.
 */
export async function searchSource(
  query: string,
  relPath?: string,
  ignoreCase = true,
  timeoutMs = GIT_TIMEOUT_MS,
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
    out = await git(args, timeoutMs);
  } catch (err) {
    if ((err as { code?: number }).code === 1) return []; // no matches
    if (isTimedOut(err)) {
      throw new Error(
        `Search timed out after ${timeoutMs} ms. Simplify the pattern (avoid backreferences and ` +
          `repeated ".*"), or narrow it with "path".`,
        { cause: err },
      );
    }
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

/**
 * Extract `relPaths` at `ref` into `dest` (`git archive | tar -x`), so tools that need a real
 * file tree, such as twig's filesystem loader with its relative includes, can read it.
 * `dest` must exist; it should be an empty temp directory. The intermediate archive is removed
 * even when extraction fails.
 */
export async function materializeTree(
  ref: string,
  relPaths: string[],
  dest: string,
): Promise<void> {
  relPaths.forEach(assertRelativePath);
  // Absolute, because git runs with `-C USWDS_SOURCE_ROOT` and tar from this process's cwd.
  const archive = path.join(path.resolve(dest), ".archive.tar");
  try {
    await git(["archive", "--format=tar", "-o", archive, ref, "--", ...relPaths]);
    await execFileAsync("tar", ["-xf", archive, "-C", dest]);
  } finally {
    await rm(archive, { force: true });
  }
}
