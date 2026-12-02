import { describe, expect, it } from "vitest";
import { getColorGuidanceTool } from "./get-color-guidance.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getColorGuidanceTool", () => {
  it("returns the overview's magic-number guidance and metadata", () => {
    const result = getColorGuidanceTool.run({ slug: "overview" }, makeFixtureStore());
    const data = JSON.parse(result.content[0].text);

    expect(data).toMatchObject({
      slug: "overview",
      title: "Using color",
      body: expect.stringContaining("A magic number of 50+"),
      _meta: { uswdsVersion: "3.9.0", resolvedRef: "v3.9.0" },
    });
  });

  it("matches the slug case-insensitively", () => {
    const result = getColorGuidanceTool.run({ slug: "Overview" }, makeFixtureStore());

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text).slug).toBe("overview");
  });

  it("returns an error with close available slugs for an unknown slug", () => {
    const result = getColorGuidanceTool.run({ slug: "system-token" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Color guidance "system-token" not found');
    expect(result.content[0].text).toContain("system-tokens");
  });
});
