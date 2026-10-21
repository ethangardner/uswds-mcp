import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { getIconRecolorabilityTool as GetIconRecolorabilityTool } from "./get-icon-recolorability.js";

let sourceRoot: string;
let getIconRecolorabilityTool: typeof GetIconRecolorabilityTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ getIconRecolorabilityTool } = await import("./get-icon-recolorability.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("getIconRecolorabilityTool", () => {
  it("classifies place-icon() as recolorable and add-icon() as not-recolorable", async () => {
    const result = await getIconRecolorabilityTool.handler(
      { slug: "accordion" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    const classifications = payload.findings.map(
      (f: { classification: string }) => f.classification,
    );
    expect(classifications).toContain("recolorable-with-mask-support");
    expect(classifications).toContain("not-recolorable");
  });

  it("returns an error when a package's styles contain no icon mixin calls", async () => {
    const result = await getIconRecolorabilityTool.handler({ slug: "button" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No icon mixin call sites");
  });
});
