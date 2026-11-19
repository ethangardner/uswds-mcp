import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Run git in the fixture repo at `root`. */
export function fixtureGit(root: string, ...args: string[]) {
  return execFileAsync("git", ["-C", root, ...args]);
}

/** Stage everything in the fixture repo at `root` and commit it under a fixed test identity. */
async function commitFixture(root: string, message: string): Promise<void> {
  await fixtureGit(root, "add", "-A");
  await fixtureGit(
    root,
    "-c",
    "user.email=test@example.com",
    "-c",
    "user.name=Test",
    "commit",
    "-m",
    message,
  );
}

/**
 * Builds a throwaway local git repo shaped like the real USWDS source tree,
 * tagged v1.0.0, so the git-shell-out tools (list_uswds_source,
 * get_uswds_source_file, search_uswds_source, get_component_source,
 * get_icon_recolorability) and src/lib/git-source.ts can be exercised for
 * real — no network access or the actual ~/devspace/uswds checkout required.
 *
 * Contains two packages: usa-accordion (with both a recolorable and a
 * non-recolorable icon mixin call, plus one file per get_component_source
 * category) and usa-button (styles only, no icon mixins — the "nothing
 * found" case for get_icon_recolorability).
 */
export async function createGitFixtureRepo(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "uswds-mcp-source-"));

  await mkdir(path.join(root, "packages/usa-accordion/src/styles"), { recursive: true });
  await mkdir(path.join(root, "packages/usa-accordion/src/content"), { recursive: true });
  await mkdir(path.join(root, "packages/usa-accordion/src/test"), { recursive: true });
  await mkdir(path.join(root, "packages/usa-button/src/styles"), { recursive: true });

  await writeFile(
    path.join(root, "packages/usa-accordion/src/styles/_usa-accordion.scss"),
    "@include place-icon('add', $accordion-icon-size);\n@include add-icon('remove');\n",
  );
  await writeFile(
    path.join(root, "packages/usa-accordion/src/index.js"),
    "export function init() {}\n",
  );
  await writeFile(
    path.join(root, "packages/usa-accordion/src/index.twig"),
    "{# accordion template #}\n",
  );
  await writeFile(
    path.join(root, "packages/usa-accordion/src/content/example.twig"),
    "{# example content #}\n",
  );
  await writeFile(
    path.join(root, "packages/usa-accordion/src/test/spec.js"),
    "test('works', () => {});\n",
  );
  await writeFile(
    path.join(root, "packages/usa-button/src/styles/_usa-button.scss"),
    ".usa-button { color: blue; }\n",
  );

  await execFileAsync("git", ["init", "-b", "main", root]);
  await commitFixture(root, "init");
  await fixtureGit(root, "tag", "v1.0.0");

  return root;
}

export async function removeGitFixtureRepo(root: string): Promise<void> {
  await rm(root, { recursive: true, force: true });
}
