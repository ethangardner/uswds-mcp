import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { listUswdsSourceTool as ListUswdsSourceTool } from "./list-uswds-source.js";

let sourceRoot: string;
let listUswdsSourceTool: typeof ListUswdsSourceTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ listUswdsSourceTool } = await import("./list-uswds-source.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("listUswdsSourceTool", () => {
  it("lists the repo root when no path is given", async () => {
    const result = await listUswdsSourceTool.handler({}, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.ref).toBe("v1.0.0");
    expect(payload.entries).toContain("packages");
  });

  it("lists immediate entries of a given directory", async () => {
    const result = await listUswdsSourceTool.handler({ path: "packages" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.entries.sort()).toEqual(["usa-accordion", "usa-button"]);
  });

  it("recursively lists every file under a path", async () => {
    const result = await listUswdsSourceTool.handler(
      { path: "packages/usa-accordion", recursive: true },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload.entries).toContain("packages/usa-accordion/src/styles/_usa-accordion.scss");
  });

  it("errors when recursive is true but no path is given", async () => {
    const result = await listUswdsSourceTool.handler({ recursive: true }, makeFixtureStore());
    expect(result.isError).toBe(true);
  });

  it("returns a not-found error for a nonexistent path", async () => {
    const result = await listUswdsSourceTool.handler(
      { path: "does-not-exist" },
      makeFixtureStore(),
    );
    expect(result.isError).toBe(true);
  });
});
