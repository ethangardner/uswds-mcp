import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createGitFixtureRepo, removeGitFixtureRepo } from "./test-support/git-fixture.js";
import type * as GitSourceModule from "./git-source.js";

let sourceRoot: string;
let gitSource: typeof GitSourceModule;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  gitSource = await import("./git-source.js");
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("git-source", () => {
  it("resolves the most recent stable version tag", async () => {
    await expect(gitSource.getSourceRef()).resolves.toBe("v1.0.0");
  });

  it("resolves the tag to a commit sha", async () => {
    const commit = await gitSource.resolveSourceCommit();
    expect(commit).toMatch(/^[0-9a-f]{40}$/);
  });

  describe("materializeTree", () => {
    let dest: string;

    beforeAll(async () => {
      dest = await mkdtemp(path.join(tmpdir(), "materialize-"));
    });

    afterAll(() => rm(dest, { recursive: true, force: true }));

    it("extracts the requested paths at the ref and leaves no archive behind", async () => {
      await gitSource.materializeTree("v1.0.0", ["packages/usa-accordion"], dest);

      await expect(
        readFile(path.join(dest, "packages/usa-accordion/src/index.js"), "utf8"),
      ).resolves.toContain("export function init");
      await expect(readdir(path.join(dest, "packages"))).resolves.toEqual(["usa-accordion"]);
      await expect(readdir(dest)).resolves.toEqual(["packages"]);
    });

    it("leaves no archive behind when it fails", async () => {
      await expect(gitSource.materializeTree("v1.0.0", ["packages/nope"], dest)).rejects.toThrow();

      expect(await readdir(dest)).not.toContain(".archive.tar");
    });

    it.each(["../etc", "/etc"])("rejects %s, outside the repo, before touching git", async (p) => {
      await expect(gitSource.materializeTree("v1.0.0", [p], dest)).rejects.toThrow(
        /relative path/i,
      );
    });
  });
});
