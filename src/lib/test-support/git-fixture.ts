import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Builds a throwaway local git repo shaped like the real USWDS source tree,
 * tagged v1.0.0, so src/lib/git-source.ts and the golden-render code can be
 * exercised for real — no network access or the actual ~/devspace/uswds
 * checkout required.
 *
 * Contains two packages: usa-accordion (a script) and usa-button (styles).
 */
export async function createGitFixtureRepo(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "uswds-mcp-source-"));

  await mkdir(path.join(root, "packages/usa-accordion/src"), { recursive: true });
  await mkdir(path.join(root, "packages/usa-button/src/styles"), { recursive: true });

  await writeFile(
    path.join(root, "packages/usa-accordion/src/index.js"),
    "export function init() {}\n",
  );
  await writeFile(
    path.join(root, "packages/usa-button/src/styles/_usa-button.scss"),
    ".usa-button { color: blue; }\n",
  );

  const git = (args: string[]) => execFileAsync("git", ["-C", root, ...args]);
  await execFileAsync("git", ["init", "-b", "main", root]);
  await git(["add", "-A"]);
  await git(["-c", "user.email=test@example.com", "-c", "user.name=Test", "commit", "-m", "init"]);
  await git(["tag", "v1.0.0"]);

  return root;
}

export async function removeGitFixtureRepo(root: string): Promise<void> {
  await rm(root, { recursive: true, force: true });
}
