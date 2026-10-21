import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { getPatternTool as GetPatternTool } from "./get-pattern.js";

let sourceRoot: string;
let getPatternTool: typeof GetPatternTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ getPatternTool } = await import("./get-pattern.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("getPatternTool", () => {
  it("returns full pattern doc with resolvedRef and no banner when there is no conditional guidance", async () => {
    const result = await getPatternTool.handler({ slug: "create-account" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).not.toContain("CONDITIONAL GUIDANCE");
    const payload = JSON.parse(result.content[0].text);
    expect(payload.title).toBe("Create an account");
    expect(payload._meta.resolvedRef).toBe("v1.0.0");
  });

  it("prepends a CONDITIONAL GUIDANCE banner into the same text block when conditionalGuidance is non-empty", async () => {
    const result = await getPatternTool.handler({ slug: "report-a-problem" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).toContain("CONDITIONAL GUIDANCE");
    expect(result.content[0].text).toContain("Report a problem");
  });

  it("returns a not-found error listing available slugs", async () => {
    const result = await getPatternTool.handler({ slug: "nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("create-account");
  });

  it("rejects a missing slug", async () => {
    await expect(getPatternTool.handler({}, makeFixtureStore())).rejects.toThrow();
  });
});
