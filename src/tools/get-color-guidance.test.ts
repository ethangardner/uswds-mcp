import { describe, expect, it } from "vitest";
import { getColorGuidanceTool } from "./get-color-guidance.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

const run = (slug: string) => getColorGuidanceTool.run({ slug }, makeFixtureStore());
const payload = (slug: string) => JSON.parse(run(slug).content[0].text);

describe("getColorGuidanceTool", () => {
  it.each(["overview", "Overview"])(
    "returns the overview's guidance and metadata for %j",
    (slug) => {
      expect(payload(slug)).toMatchObject({
        slug: "overview",
        title: "Using color",
        body: expect.stringContaining("A magic number of 50+"),
        _meta: { uswdsVersion: "3.9.0", resolvedRef: "v3.9.0" },
      });
    },
  );

  it("returns an error with close available slugs for an unknown slug", () => {
    const result = run("system-token");

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Color guidance "system-token" not found');
    expect(result.content[0].text).toContain("system-tokens");
  });
});
