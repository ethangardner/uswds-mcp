import { describe, it, expect } from "vitest";
import { getUtilityTool } from "./get-utility.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getUtilityTool", () => {
  it.each(["border", "Border"])("returns the full utility doc for %s", (slug) => {
    const result = getUtilityTool.run({ slug }, makeFixtureStore());
    const utility = JSON.parse(result.content[0].text);

    expect(utility.title).toBe("Border");
    expect(utility.utilities).toHaveLength(1);
  });

  it("returns a not-found error naming the slug as sent and listing available slugs", () => {
    const result = getUtilityTool.run({ slug: "Nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Utility "Nope" not found');
    expect(result.content[0].text).toContain("border");
  });
});
