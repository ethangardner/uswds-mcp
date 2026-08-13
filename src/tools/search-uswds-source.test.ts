import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { searchUswdsSourceTool as SearchUswdsSourceTool } from "./search-uswds-source.js";

let sourceRoot: string;
let searchUswdsSourceTool: typeof SearchUswdsSourceTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ searchUswdsSourceTool } = await import("./search-uswds-source.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("searchUswdsSourceTool", () => {
  it("finds matches across the whole tree", async () => {
    const result = await searchUswdsSourceTool.handler({ query: "place-icon" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.matchCount).toBeGreaterThan(0);
    expect(payload.results[0].file).toContain("_usa-accordion.scss");
  });

  it("scopes the search to a given path", async () => {
    const result = await searchUswdsSourceTool.handler(
      { query: "place-icon", path: "packages/usa-button" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload.matchCount).toBe(0);
  });

  it("returns an empty (not error) result for a query with no matches", async () => {
    const result = await searchUswdsSourceTool.handler(
      { query: "this-string-does-not-exist-anywhere" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(result.isError).toBeUndefined();
    expect(payload.matchCount).toBe(0);
    expect(payload.results).toEqual([]);
  });
});
