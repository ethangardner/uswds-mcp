import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import type * as SourceTreeModule from "./source-tree.js";
import type * as GitSourceModule from "../lib/git-source.js";

let fixtureRoot: string;
let cacheRoot: string;
let commit: string;
let sourceTree: typeof SourceTreeModule;
let gitSource: typeof GitSourceModule;
const savedRoot = process.env.USWDS_SOURCE_ROOT;

beforeAll(async () => {
  fixtureRoot = await createGitFixtureRepo();
  cacheRoot = await mkdtemp(path.join(tmpdir(), "source-tree-test-"));
  process.env.USWDS_SOURCE_ROOT = fixtureRoot;
  vi.resetModules();
  gitSource = await import("../lib/git-source.js");
  sourceTree = await import("./source-tree.js");
  commit = await gitSource.resolveSourceCommit();
});

afterAll(async () => {
  if (savedRoot === undefined) delete process.env.USWDS_SOURCE_ROOT;
  else process.env.USWDS_SOURCE_ROOT = savedRoot;
  await removeGitFixtureRepo(fixtureRoot);
  await rm(cacheRoot, { recursive: true, force: true });
});

describe("packagesTree", () => {
  it("extracts packages/ at the commit, once, into a directory named for it", async () => {
    const [a, b] = await Promise.all([
      sourceTree.packagesTree(commit, cacheRoot),
      sourceTree.packagesTree(commit, cacheRoot),
    ]);

    expect(a).toBe(b);
    expect(path.basename(a)).toContain(commit);
    expect(await readdir(path.join(a, "packages"))).toEqual(["usa-accordion", "usa-button"]);
    expect(await readdir(cacheRoot)).toEqual([path.basename(a)]);
  });

  it("reuses a directory another process already extracted", async () => {
    vi.resetModules();
    const fresh: typeof SourceTreeModule = await import("./source-tree.js");
    const first = await sourceTree.packagesTree(commit, cacheRoot);

    await expect(fresh.packagesTree(commit, cacheRoot)).resolves.toBe(first);
    expect(await readdir(cacheRoot)).toEqual([path.basename(first)]);
  });

  it.each(["v1.0.0", "../x", "abc"])("refuses %s, which isn't a full commit SHA", async (ref) => {
    await expect(sourceTree.packagesTree(ref, cacheRoot)).rejects.toThrow(/commit SHA/);
  });
});
