import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "node:fs";
import { SITE_ROOT, USWDS_SOURCE_ROOT } from "../config.js";
import { loadAllContent } from "../loaders/index.js";
import { getComponentTool } from "./get-component.js";
import { searchTool } from "./search.js";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { getTemplateMarkupTool } from "./get-template-markup.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { getColorGuidanceTool } from "./get-color-guidance.js";
import { getUtilityTool } from "./get-utility.js";
import UTILITY_CLASSES from "../data/utility-classes.json" with { type: "json" };
import { assignedClassNames, classRules } from "../lib/test-support/utility-classes.js";
import type { ContentStore } from "../types.js";
import {
  COMPONENT_RELATED_TEMPLATES,
  PATTERN_RELATED_TEMPLATES,
} from "../lib/related-templates.js";

// These run only when the pinned trees are cached (the server fetches them on first start), e.g.
// locally on a dev machine. They validate actual content/relevance, not just plumbing — Tier 1's
// fixture-backed tests already cover the plumbing and run everywhere, including CI.
const hasRealData = existsSync(SITE_ROOT) && existsSync(USWDS_SOURCE_ROOT);

describe.skipIf(!hasRealData)("real USWDS data spot checks", () => {
  let store: ContentStore;

  beforeAll(async () => {
    store = await loadAllContent();
  });

  it.each([
    ["accordion", undefined, "usa-accordion", 'class="usa-accordion'],
    ["accordion", "bordered", "usa-accordion~bordered", "usa-accordion--bordered"],
    ["table", "compact", "usa-table--scrollable~compact", "usa-table--compact"],
    ["text-input", "showcase", "usa-input--showcase", 'role="alert"'],
  ])("get_component_markup(%s, %s) renders %s", async (slug, variant, expected, markup) => {
    const result = await getComponentMarkupTool.run({ slug, variant }, store);
    const payload = JSON.parse(result.content[0].text);

    expect(payload).toMatchObject({ variant: expected, markup: expect.stringContaining(markup) });
  });

  /** A class's rule list, matched by one rule's declarations. */
  const withRule = (css: string) => expect.arrayContaining([expect.objectContaining({ css })]);

  it.each([
    ["margin-and-padding", "margin-top-2", "margin-top: 1rem", "tablet:"],
    ["color", "bg-primary", "background-color: #005ea2", "hover:"],
    ["text-styles", "text-bold", "font-weight: 700", "tablet:"],
    ["paragraph-styles", "text-center", "text-align: center", undefined],
    ["flex", "flex-align-center", "align-items: center", undefined],
    ["layout-grid", "grid-col-6", withRule("flex: 0 1 auto; width: 50%"), "tablet:"],
    [
      "layout-grid",
      "grid-gap-2",
      withRule("margin-left: -0.5rem; margin-right: -0.5rem"),
      "tablet:",
    ],
    [
      "font-size-and-family",
      "font-mono-3xs",
      withRule(
        "font-family: Roboto Mono Web, Bitstream Vera Sans Mono, Consolas, Courier, monospace",
      ),
      "tablet:",
    ],
  ])("get_utility(%s) lists %s with its CSS", (slug, name, css, variant) => {
    const { classes } = JSON.parse(getUtilityTool.run({ slug }, store).content[0].text);
    const group = classes.find((g: { rules: Record<string, unknown> }) => name in g.rules);

    expect(group?.rules[name]).toEqual(css);
    expect(group?.variants).toEqual(variant ? expect.arrayContaining([variant]) : []);
  });

  it("retains descendant and conditional rules for classes that have them", () => {
    const aspect = classRules(store.utilities.get("height-and-width")!, "add-aspect-1x1");
    const container = classRules(store.utilities.get("layout-grid")!, "grid-container");

    expect(aspect).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          selector: ".add-aspect-1x1>*",
          atRules: ["@supports (aspect-ratio: 1)"],
        }),
        expect.objectContaining({
          selector: "img.add-aspect-1x1",
          css: "object-fit: cover",
          atRules: ["@supports (aspect-ratio: 1)"],
        }),
      ]),
    );
    expect(container).toEqual(
      expect.arrayContaining([
        {
          selector: ".grid-container",
          css: "padding-left: 2rem; padding-right: 2rem",
          atRules: ["@media all and (min-width: 64em)"],
        },
      ]),
    );
  });

  it("assigns every generated class exactly once except the undocumented cursor classes", () => {
    const empty = [...store.utilities.values()].filter((u) => u.classes.length === 0);
    const assigned = assignedClassNames(store.utilities.values());
    const generated = Object.values(UTILITY_CLASSES).flatMap((classes) =>
      classes.map((utilityClass) => utilityClass.class),
    );
    const expectedMissing = [
      "cursor-auto",
      "cursor-default",
      "cursor-move",
      "cursor-not-allowed",
      "cursor-pointer",
      "cursor-wait",
    ];

    expect(empty.map((u) => u.slug)).toEqual([]);
    expect(assigned).toHaveLength(new Set(assigned).size);
    expect(generated.filter((name) => !assigned.includes(name)).sort()).toEqual(expectedMissing);
    expect([...assigned].sort()).toEqual(
      generated.filter((name) => !expectedMissing.includes(name)).sort(),
    );
  });

  it("get_design_tokens('spacing') returns the site's spacing scale", () => {
    const result = getDesignTokensTool.run({ category: "spacing" }, store);

    expect(result.content[0].text).toMatch(/token: '205'\n\s+value: 20px/);
  });

  /** The cleaned body `get_color_guidance` serves for a pinned color page. */
  const colorBody = (slug: string): string =>
    JSON.parse(getColorGuidanceTool.run({ slug }, store).content[0].text).body;

  it("loads exactly the six pinned color guidance pages", () => {
    expect([...store.colorGuidance.keys()].sort()).toEqual([
      "landing",
      "overview",
      "state-tokens",
      "system-palette-adjust",
      "system-tokens",
      "theme-tokens",
    ]);
  });

  it.each(["40", "50", "70"])("the color overview includes the %s+ magic-number rule", (n) => {
    expect(colorBody("overview")).toMatch(new RegExp(`magic number of ${n}\\+`, "i"));
  });

  it("serves the system-tokens usage table as Markdown without the generated palette", () => {
    const body = colorBody("system-tokens");

    expect(body).toContain("| function | color: color({color}) | color: color('gray-30') |");
    expect(body).not.toMatch(/vivid|<|\{%/);
  });

  it.each([
    // Kramdown attributes such as `{:.token}` sit against real text; removing them must not remove
    // the space, line break or blank line after them.
    ["theme-tokens", "[system color](/design-tokens/color/system-tokens/) token"],
    ["state-tokens", "[color](/design-tokens/color/system-tokens/) token"],
    ["overview", "#color-and-contrast)\n- Color and readability\n"],
    ["overview", "/low-vision-needs/)\n\n## Tools\n"],
    // The customize-color-token include, with its arguments filled in.
    ["theme-tokens", '$theme-color-primary-vivid: "blue-warm-50v"'],
    ["state-tokens", "Set any unused theme color to `false`."],
    // HTML inside a fenced code example.
    ["theme-tokens", '// utility\n<div class="bg-primary">...</div>'],
    // Removed token-data loops leave a pointer; the landing page lists its guidance pages.
    ["theme-tokens", "## Theme color tokens table\n\nToken data: use `get_design_tokens`"],
    ["system-palette-adjust", "Token data: use `get_design_tokens` with category `color`."],
    ["overview", "grades 5–90:\n\n(Rendered example omitted.)"],
    [
      "landing",
      "Color guidance pages: `overview`, `theme-tokens`, `state-tokens`, `system-tokens`.",
    ],
  ])("color guidance %s serves %j", (slug, text) => {
    expect(colorBody(slug)).toContain(text);
  });

  it.each(["contrast", "magic number"])(
    "search(%j) across every type ranks the color overview in the top 3",
    (query) => {
      const results = JSON.parse(searchTool.run({ query }, store).content[0].text);

      expect(results.slice(0, 3).map((r: { slug: string }) => r.slug)).toContain("overview");
    },
  );

  it("search('further reading') doesn't rank color guidance first for its navigation heading", () => {
    const [first] = JSON.parse(searchTool.run({ query: "further reading" }, store).content[0].text);

    expect(first.type).not.toBe("color-guidance");
  });

  it("the color overview drops its gray-grade figure and whitespace-only lines", () => {
    const body = colorBody("overview");

    expect(body).not.toMatch(/^[ \t]*\d+[ \t]*$/m);
    expect(body).not.toMatch(/^[ \t]+$/m);
  });

  it.each([
    ["accordion"],
    // Guidance lives under _components/sidenav/guidance/ on disk, a directory name that differs
    // from this permalink-derived slug — regression check for the loader bug that left it empty.
    ["side-navigation"],
  ])("get_component('%s') returns real guidance", async (slug) => {
    const result = await getComponentTool.run({ slug }, store);
    const payload = JSON.parse(result.content[result.content.length - 1].text);

    expect(payload.slug).toBe(slug);
    expect(payload.guidance.whenToUse).toBeTruthy();
  });

  it("get_component resolves 'sidenav', side-navigation's package name without usa-", async () => {
    const result = await getComponentTool.run({ slug: "sidenav" }, store);
    const payload = JSON.parse(result.content[result.content.length - 1].text);

    expect(payload.slug).toBe("side-navigation");
  });

  it.each([
    ["components", COMPONENT_RELATED_TEMPLATES],
    ["patterns", PATTERN_RELATED_TEMPLATES],
  ] as const)("%s with related templates exist, and each template renders", async (kind, table) => {
    for (const [slug, entries] of Object.entries(table)) {
      expect(store[kind].has(slug), slug).toBe(true);
      for (const { template } of entries) {
        const markup = await getTemplateMarkupTool.run({ slug: template }, store);
        expect(markup.isError, template).toBeFalsy();
      }
    }
  });

  it("search('accordion') surfaces the accordion component in the top 3 results", async () => {
    const result = searchTool.run({ query: "accordion" }, store);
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
    const result = searchTool.run({ query: "form validation" }, store);
    const results = JSON.parse(result.content[0].text);

    expect(results.length).toBeGreaterThan(0);
  });

  it("no pattern lists the same item in both dos and donts", () => {
    const offenders = [...store.patterns]
      .map(
        ([slug, pattern]) => [slug, pattern.dos.filter((d) => pattern.donts.includes(d))] as const,
      )
      .filter(([, overlap]) => overlap.length > 0);

    expect(offenders).toEqual([]);
  });

  it.each([
    ["alert", false],
    ["tooltip", true],
    ["accordion", true],
    ["button", false],
    ["footer", false],
    ["language-selector", false],
    ["search", false],
    ["table", false],
  ])("%s has requiresJs=%s, keyed off its source tree", (slug, requiresJs) => {
    expect(store.components.get(slug)?.jsInitialization?.requiresJs ?? false).toBe(requiresJs);
  });

  it.each([
    ["button", undefined, false],
    ["button", "links", true],
    ["footer", undefined, false],
    ["footer", "big", true],
    ["language-selector", undefined, false],
    ["language-selector", "three-or-more", true],
    ["search", undefined, false],
    ["table", undefined, false],
    ["table", "sortable", true],
    ["accordion", undefined, true],
    ["alert", undefined, false],
    ["card", undefined, true],
    ["button-group", undefined, true],
  ])("get_component_markup(%s, %s) reports requiresJs=%s", async (slug, variant, requiresJs) => {
    const result = await getComponentMarkupTool.run({ slug, variant }, store);

    expect(JSON.parse(result.content[0].text).requiresJs).toBe(requiresJs);
  });

  it.each([
    ["accordion", true],
    ["button", false],
    ["footer", false],
    ["language-selector", false],
    ["search", false],
    ["table", false],
  ])("get_component(%s) JAVASCRIPT REQUIRED banner: %s", async (slug, banner) => {
    const result = await getComponentTool.run({ slug }, store);

    expect(result.content[0].text.includes("JAVASCRIPT REQUIRED")).toBe(banner);
  });
});
