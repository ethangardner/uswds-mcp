import { describe, it, expect } from "vitest";
import { getUtilityTool } from "./get-utility.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getUtilityTool", () => {
  it("returns the full utility doc for a known slug", () => {
    const result = getUtilityTool.handler({ slug: "border" }, makeFixtureStore());
    const utility = JSON.parse(result.content[0].text);

    expect(utility.title).toBe("Border");
    expect(utility.utilities).toHaveLength(1);
  });

  it("returns a not-found error listing available slugs for an unknown slug", () => {
    const result = getUtilityTool.handler({ slug: "nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not found");
    expect(result.content[0].text).toContain("border");
  });

  it("throws on missing required slug", () => {
    expect(() => getUtilityTool.handler({}, makeFixtureStore())).toThrow();
  });
});
