import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { getUswdsSourceFileTool as GetUswdsSourceFileTool } from "./get-uswds-source-file.js";

let sourceRoot: string;
let getUswdsSourceFileTool: typeof GetUswdsSourceFileTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ getUswdsSourceFileTool } = await import("./get-uswds-source-file.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("getUswdsSourceFileTool", () => {
  it("returns the file content labeled with the resolved ref", async () => {
    const result = await getUswdsSourceFileTool.handler(
      { path: "packages/usa-accordion/src/index.js" },
      makeFixtureStore(),
    );

    expect(result.content[0].text).toContain("v1.0.0");
    expect(result.content[0].text).toContain("export function init");
  });

  it("returns a not-found error for a path that doesn't exist at the ref", async () => {
    const result = await getUswdsSourceFileTool.handler(
      { path: "does/not/exist.scss" },
      makeFixtureStore(),
    );

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not found");
  });

  it("rejects absolute paths instead of silently reading outside the repo", async () => {
    await expect(
      getUswdsSourceFileTool.handler({ path: "/etc/passwd" }, makeFixtureStore()),
    ).rejects.toThrow();
  });

  it("rejects path traversal segments", async () => {
    await expect(
      getUswdsSourceFileTool.handler({ path: "../../etc/passwd" }, makeFixtureStore()),
    ).rejects.toThrow();
  });
});
