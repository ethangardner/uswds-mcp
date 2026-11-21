import { describe, it, expect } from "vitest";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import { getTemplateTool } from "./get-template.js";

describe("getTemplateTool", () => {
  it("returns full template documentation with guidance and metadata", async () => {
    const result = await getTemplateTool.handler({ slug: "landing" }, makeFixtureStore());
    const data = JSON.parse(result.content[0].text);

    expect(data.slug).toBe("landing");
    expect(data.title).toBe("Landing page");
    expect(data.guidance.whenToUse).toBe("Use as the homepage or main entry point.");
    expect(data.guidance.accessibility).toBe("Ensure landmarks are clearly defined.");
    expect(data.componentsUsed).toEqual(["Header", "Hero", "Footer"]);
    expect(data._meta.uswdsVersion).toBe("3.9.0");
    expect(data._meta.resolvedRef).toBe("v3.9.0");
  });

  it.each([
    ["landing-page", "landing"],
    ["LANDING", "landing"],
    ["usa-landing", "landing"],
    ["address", "address-form"],
  ])("finds the template named %s as %s", async (slug, expected) => {
    const result = await getTemplateTool.handler({ slug }, makeFixtureStore());

    expect(JSON.parse(result.content[0].text).slug).toBe(expected);
  });

  it("returns not found for unknown template slugs", async () => {
    const result = await getTemplateTool.handler({ slug: "unknown-template" }, makeFixtureStore());
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Template "unknown-template" not found');
  });
});
