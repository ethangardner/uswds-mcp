import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createGitFixtureRepo,
  fixtureGit,
  removeGitFixtureRepo,
} from "./test-support/git-fixture.js";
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

  it("reads a file's content at the resolved ref", async () => {
    const content = await gitSource.readSourceFile("packages/usa-accordion/src/index.js");
    expect(content).toContain("export function init");
  });

  it("throws SourceFileNotFoundError for a path that doesn't exist at the ref", async () => {
    await expect(gitSource.readSourceFile("nope.txt")).rejects.toBeInstanceOf(
      gitSource.SourceFileNotFoundError,
    );
  });

  it("rejects absolute paths and path traversal before touching git", async () => {
    await expect(gitSource.readSourceFile("/etc/passwd")).rejects.toThrow(/relative path/i);
    await expect(gitSource.readSourceFile("../../etc/passwd")).rejects.toThrow(/relative path/i);
  });

  it("lists immediate entries of a directory", async () => {
    const entries = await gitSource.listSourceEntries("packages");
    expect(entries.sort()).toEqual(["usa-accordion", "usa-button"]);
  });

  it("recursively lists files under a directory", async () => {
    const files = await gitSource.listSourceFiles("packages/usa-accordion");
    expect(files).toContain("packages/usa-accordion/src/index.js");
    expect(files).toContain("packages/usa-accordion/src/styles/_usa-accordion.scss");
  });

  it("searches file contents via git grep", async () => {
    const matches = await gitSource.searchSource("place-icon");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].file).toContain("_usa-accordion.scss");
  });

  it("returns no matches (not an error) for a query that doesn't appear anywhere", async () => {
    const matches = await gitSource.searchSource("this-string-does-not-exist-anywhere");
    expect(matches).toEqual([]);
  });

  it("retries the ref lookup after a failure, then keeps the ref it found", async () => {
    // A fresh module and repo, so the tag changes and the cached ref don't leak into other tests.
    const root = await createGitFixtureRepo();
    process.env.USWDS_SOURCE_ROOT = root;
    vi.resetModules();
    try {
      const source = await import("./git-source.js");
      await fixtureGit(root, "tag", "-d", "v1.0.0");
      await expect(source.getSourceRef()).rejects.toThrow(/no stable version tags/i);

      await fixtureGit(root, "tag", "v1.0.0");
      await expect(source.getSourceRef()).resolves.toBe("v1.0.0");

      await fixtureGit(root, "tag", "v1.0.1");
      await expect(source.getSourceRef()).resolves.toBe("v1.0.0");
    } finally {
      process.env.USWDS_SOURCE_ROOT = sourceRoot;
      await removeGitFixtureRepo(root);
    }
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

    it("rejects paths outside the repo before touching git", async () => {
      await expect(gitSource.materializeTree("v1.0.0", ["../etc"], dest)).rejects.toThrow(
        /relative path/i,
      );
    });
  });
});
