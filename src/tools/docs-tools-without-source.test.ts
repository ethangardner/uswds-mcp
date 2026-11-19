import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { makeFixtureStore } from "./test-support/fixture-store.js";

// These tools serve uswds-site content; the source ref is only metadata. A user without a
// usable USWDS_SOURCE_ROOT must still get docs, not raw git stderr.
beforeAll(() => {
  process.env.USWDS_SOURCE_ROOT = "/nonexistent/uswds-source";
});

afterAll(() => {
  delete process.env.USWDS_SOURCE_ROOT;
});

describe.each([
  ["get_component", "button", async () => (await import("./get-component.js")).getComponentTool],
  ["get_pattern", "create-account", async () => (await import("./get-pattern.js")).getPatternTool],
  ["get_template", "landing", async () => (await import("./get-template.js")).getTemplateTool],
])("%s without a usable USWDS source repo", (_name, slug, loadTool) => {
  it("serves the docs with a null resolvedRef", async () => {
    const result = await (await loadTool()).handler({ slug }, makeFixtureStore());

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content.at(-1)!.text);
    expect(payload._meta.resolvedRef).toBeNull();
  });
});
