import { mkdtemp, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { materializeTree } from "../lib/git-source.js";
import { memo } from "../lib/memo.js";

const trees = new Map<string, Promise<string>>();

const exists = (p: string) =>
  stat(p).then(
    () => true,
    () => false,
  );

/**
 * The USWDS source's `packages/` at `commit`, as a real file tree twig can read, extracted once.
 * The directory is named for the commit and shared across processes and restarts: it is
 * extracted to a temp sibling and renamed into place, so a reader never sees a partial tree, and
 * whichever process renames first wins.
 *
 * @param commit - A full commit SHA, which makes the directory name safe and its content fixed.
 * @param cacheRoot - Where the trees live; the OS temp directory by default.
 * @returns The directory containing `packages/`.
 * @throws If `commit` isn't a 40-character SHA, or `git archive` fails.
 */
export function packagesTree(commit: string, cacheRoot = tmpdir()): Promise<string> {
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    return Promise.reject(new Error(`"${commit}" is not a full commit SHA.`));
  }
  const dir = path.join(cacheRoot, `uswds-mcp-packages-${commit}`);
  return memo(trees, dir, () => extractOnce(commit, dir));
}

async function extractOnce(commit: string, dir: string): Promise<string> {
  if (await exists(dir)) return dir;
  const staging = await mkdtemp(`${dir}.tmp-`);
  try {
    await materializeTree(commit, ["packages"], staging);
    await rename(staging, dir);
  } catch (err) {
    await rm(staging, { recursive: true, force: true });
    // Another process renamed its copy into place first; theirs is identical.
    if (await exists(dir)) return dir;
    throw err;
  }
  return dir;
}
