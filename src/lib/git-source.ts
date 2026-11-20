import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rm } from "node:fs/promises";
import { USWDS_SOURCE_ROOT, USWDS_SOURCE_REF_OVERRIDE } from "../config.js";

const execFileAsync = promisify(execFile);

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
    const e = err as { stderr?: string };
    throw new Error(e.stderr?.trim() || String(err), { cause: err });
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
 * The git ref the golden renders and the guidance tools' `resolvedRef` use for the lifetime
 * of this process.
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
