import { describe, it, expect } from "vitest";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import { getPatternTool } from "./get-pattern.js";

describe("getPatternTool", () => {
  it("returns full pattern doc with resolvedRef and no banner when there is no conditional guidance", async () => {
    const result = await getPatternTool.handler({ slug: "create-account" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).not.toContain("CONDITIONAL GUIDANCE");
    const payload = JSON.parse(result.content[0].text);
    expect(payload.title).toBe("Create an account");
    expect(payload._meta.resolvedRef).toBe("v3.9.0");
  });

  it("prepends a CONDITIONAL GUIDANCE banner into the same text block when conditionalGuidance is non-empty", async () => {
    const result = await getPatternTool.handler({ slug: "report-a-problem" }, makeFixtureStore());

    expect(result.content).toHaveLength(1);
    expect(result.content[0].text).toContain("CONDITIONAL GUIDANCE");
    expect(result.content[0].text).toContain("Report a problem");
  });

  it("names the conditional guidance item count without saying it MUST be presented", async () => {
    const result = await getPatternTool.handler({ slug: "report-a-problem" }, makeFixtureStore());

    expect(result.content[0].text).not.toMatch(/\bMUST\b/);
    expect(getPatternTool.description).not.toMatch(/\bMUST\b/);
    expect(result.content[0].text).toContain("CONDITIONAL GUIDANCE: This pattern contains 1 item");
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
