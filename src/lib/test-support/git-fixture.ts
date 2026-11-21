import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Builds a throwaway local git repo shaped like the real USWDS source tree, so pinned fetches can
 * run against real git without the network. It serves any commit and partial clones, as GitHub
 * does.
 *
 * Contains packages/usa-accordion/src/index.js and a top-level README.md, outside `packages/`.
 *
 * @returns The repo's path and its one commit's SHA.
 */
export async function createGitFixtureRepo(): Promise<{ root: string; commit: string }> {
  const root = await mkdtemp(path.join(tmpdir(), "uswds-mcp-source-"));

  await mkdir(path.join(root, "packages/usa-accordion/src"), { recursive: true });
  await writeFile(
    path.join(root, "packages/usa-accordion/src/index.js"),
    "export function init() {}\n",
  );
  await writeFile(path.join(root, "README.md"), "# USWDS\n");

  await execFileAsync("git", ["init", "-b", "main", root]);
  await fixtureGit(root, "config", "uploadpack.allowAnySHA1InWant", "true");
  await fixtureGit(root, "config", "uploadpack.allowFilter", "true");
  await fixtureGit(root, "add", "-A");
  await fixtureGit(root, "commit", "-m", "init");

  const { stdout } = await fixtureGit(root, "rev-parse", "HEAD");
  return { root, commit: stdout.trim() };
}

/** Run git in `root` with a fixed author, so commits work without a git identity. */
export function fixtureGit(root: string, ...args: string[]) {
  return execFileAsync("git", [
    "-C",
    root,
    "-c",
    "user.email=test@example.com",
    "-c",
    "user.name=Test",
    ...args,
  ]);
}

export async function removeGitFixtureRepo(root: string): Promise<void> {
  await rm(root, { recursive: true, force: true });
}
