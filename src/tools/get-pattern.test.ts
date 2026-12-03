import { describe, it, expect } from "vitest";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import { getPatternTool } from "./get-pattern.js";

describe("getPatternTool", () => {
  it("returns full pattern doc with resolvedRef and no banner when there is no conditional guidance", async () => {
    const result = await getPatternTool.run({ slug: "create-account" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).not.toContain("CONDITIONAL GUIDANCE");
    const payload = JSON.parse(result.content[0].text);
    expect(payload.title).toBe("Create an account");
    expect(payload._meta.resolvedRef).toBe("v3.9.0");
  });

  it("prepends a CONDITIONAL GUIDANCE banner into the same text block when conditionalGuidance is non-empty", async () => {
    const result = await getPatternTool.run({ slug: "report-a-problem" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).toContain("CONDITIONAL GUIDANCE");
    expect(result.content[0].text).toContain("Report a problem");
  });

  it("names the conditional guidance item count without saying it MUST be presented", async () => {
    const result = await getPatternTool.run({ slug: "report-a-problem" }, makeFixtureStore());

    expect(result.content[0].text).not.toMatch(/\bMUST\b/);
    expect(getPatternTool.description).not.toMatch(/\bMUST\b/);
    expect(result.content[0].text).toContain("CONDITIONAL GUIDANCE: This pattern contains 1 item");
  });

  it("matches the slug case-insensitively, keeping the pattern's related templates", async () => {
    const store = makeFixtureStore();
    const slug = "patterns-create-a-user-profile-name";
    store.patterns.set(slug, { ...store.patterns.get("create-account")!, slug });
    const result = await getPatternTool.run({ slug: slug.toUpperCase() }, store);
    const payload = JSON.parse(result.content[0].text);

    expect(payload.slug).toBe(slug);
    expect(payload.relatedTemplates[0].template).toBe("name-form");
  });

  it("returns a not-found error naming the slug as sent and listing available slugs", async () => {
    const result = await getPatternTool.run({ slug: "Nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Pattern "Nope" not found');
    expect(result.content[0].text).toContain("create-account");
  });
});
