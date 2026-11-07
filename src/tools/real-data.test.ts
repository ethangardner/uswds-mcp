import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { SITE_ROOT, USWDS_SOURCE_ROOT } from "../config.js";
import { loadAllContent } from "../loaders/index.js";
import { getComponentTool } from "./get-component.js";
import { searchTool } from "./search.js";
import { getIconRecolorabilityTool } from "./get-icon-recolorability.js";
import { getComponentMarkupTool } from "./get-component-markup.js";

// These run only when the real sibling repos (~/devspace/uswds-site and
// ~/devspace/uswds) are present, e.g. locally on a dev machine. They validate
// actual content/relevance, not just plumbing — Tier 1's fixture-backed tests
// already cover the plumbing and run everywhere, including CI.
const hasRealData = existsSync(SITE_ROOT) && existsSync(USWDS_SOURCE_ROOT);

describe.skipIf(!hasRealData)("real USWDS data spot checks", () => {
  it.each([
    ["accordion", undefined, "usa-accordion", 'class="usa-accordion'],
    ["accordion", "bordered", "usa-accordion~bordered", "usa-accordion--bordered"],
    ["table", "compact", "usa-table--scrollable~compact", "usa-table--compact"],
    ["text-input", "showcase", "usa-input--showcase", 'role="alert"'],
  ])("get_component_markup(%s, %s) renders %s", async (slug, variant, expected, markup) => {
    const store = await loadAllContent();
    const result = await getComponentMarkupTool.handler({ slug, variant }, store);
    const payload = JSON.parse(result.content[0].text);

    expect(payload).toMatchObject({ variant: expected, markup: expect.stringContaining(markup) });
  });

  it("get_component('accordion') returns real guidance", async () => {
    const store = await loadAllContent();
    const result = await getComponentTool.handler({ slug: "accordion" }, store);
    const payload = JSON.parse(result.content[result.content.length - 1].text);

    expect(payload.slug).toBe("accordion");
    expect(payload.guidance.whenToUse).toBeTruthy();
  });

  it("search('accordion') surfaces the accordion component in the top 3 results", async () => {
    const store = await loadAllContent();
    const result = searchTool.handler({ query: "accordion" }, store);
    const results = JSON.parse(result.content[0].text);

    expect(
      results
        .slice(0, 3)
        .some(
          (r: { slug: string; type: string }) => r.slug === "accordion" && r.type === "component",
        ),
    ).toBe(true);
  });

  it("search('form validation') returns plausible, non-empty results", async () => {
    const store = await loadAllContent();
    const result = searchTool.handler({ query: "form validation" }, store);
    const results = JSON.parse(result.content[0].text);

    expect(results.length).toBeGreaterThan(0);
  });

  it("get_icon_recolorability('banner') classifies at least one real mixin usage", async () => {
    const store = await loadAllContent();
    const result = await getIconRecolorabilityTool.handler({ slug: "banner" }, store);
    const payload = JSON.parse(result.content[0].text);

    expect(payload.findings.length).toBeGreaterThan(0);
  });
});
