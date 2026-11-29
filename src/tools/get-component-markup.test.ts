import { describe, it, expect, beforeEach, vi } from "vitest";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { getComponentTool } from "./get-component.js";
import { TOOLS } from "./index.js";
import { NoGoldenMarkupError, readGolden, type Golden } from "../golden/markup.js";
import type { Component, ContentStore } from "../types.js";
import { buildTemplate } from "./test-support/fixture-store.js";

vi.mock("../golden/markup.js", async (original) => ({
  ...(await original<typeof import("../golden/markup.js")>()),
  readGolden: vi.fn(),
}));
const read = vi.mocked(readGolden);

const golden: Golden = {
  package: "usa-accordion",
  variant: "usa-accordion~bordered",
  variants: ["usa-accordion", "usa-accordion~bordered"],
  template: "packages/usa-accordion/src/usa-accordion.twig",
  markup: '<div class="usa-accordion usa-accordion--bordered"></div>\n',
};

const store = {
  uswdsVersion: "3.9.0",
  components: new Map(
    [
      ["accordion", "usa-accordion"],
      ["unrendered", "usa-unrendered"],
      ["data-visualizations", ""],
      ["icon", "usa-icon"],
    ].map(([slug, pkg]) => [
      slug,
      { slug, package: pkg, jsInitialization: { requiresJs: slug === "accordion" } } as Component,
    ]),
  ),
  templates: new Map([
    ["landing", buildTemplate("landing", { permalink: "/templates/landing-page/" })],
  ]),
} as ContentStore;

const call = (args: unknown) => getComponentMarkupTool.run(args, store);

describe("get_component_markup", () => {
  beforeEach(() => {
    read.mockReset();
    read.mockResolvedValue(golden);
  });

  it("is registered, and get_component points agents at it", () => {
    expect(TOOLS).toContain(getComponentMarkupTool);
    expect(getComponentTool.description).toContain("get_component_markup");
  });

  it.each([
    /keep.*(classes|structure)/i,
    /heading levels?.*outline/i,
    /only one h1/i,
    /availableVariants/,
  ])("tells agents what to keep, adjust and pick: %s", (guidance) => {
    expect(getComponentMarkupTool.description).toMatch(guidance);
  });

  it("returns the render with its provenance and the other variants", async () => {
    const result = await call({ slug: "accordion", variant: "bordered" });

    expect(read).toHaveBeenCalledWith("usa-accordion", { variant: "bordered" });
    expect(JSON.parse(result.content[0].text)).toEqual({
      component: "accordion",
      package: "usa-accordion",
      variant: "usa-accordion~bordered",
      template: "packages/usa-accordion/src/usa-accordion.twig",
      uswdsVersion: "3.9.0",
      markup: golden.markup,
      requiresJs: true,
      availableVariants: golden.variants,
    });
  });

  it.each([
    ["always", { requiresJs: true }, "<div></div>", true],
    ["none", undefined, "<div></div>", false],
    [
      "none, but markup has another package's hook",
      undefined,
      '<a class="usa-button" href="#">',
      true,
    ],
    [
      "conditional, markup has the hook",
      { requiresJs: false, requiredWhen: "sortable" },
      "<th data-sortable>",
      true,
    ],
    [
      "conditional, markup lacks the hook",
      { requiresJs: false, requiredWhen: "sortable" },
      "<th>",
      false,
    ],
  ])(
    "reports requiresJs for the variant returned: %s",
    async (_name, jsInitialization, markup, expected) => {
      const table = { slug: "table", package: "usa-table", jsInitialization } as Component;
      read.mockResolvedValue({ ...golden, package: "usa-table", markup });

      const result = await getComponentMarkupTool.run({ slug: "table" }, {
        ...store,
        components: new Map([["table", table]]),
      } as ContentStore);

      expect(JSON.parse(result.content[0].text).requiresJs).toBe(expected);
    },
  );

  it.each([
    ["a case-insensitive slug", "ACCORDION", "accordion"],
    ["a package name", "usa-accordion", "accordion"],
  ])("resolves %s (%s) to the canonical slug in the payload", async (_label, slug, expected) => {
    const result = await call({ slug, variant: "bordered" });
    expect(JSON.parse(result.content[0].text).component).toBe(expected);
  });

  it.each([
    [
      "unrendered",
      /^"unrendered" has no rendered markup \(package usa-unrendered\)\. Use get_component for its guidance/,
    ],
    [
      "data-visualizations",
      /^"data-visualizations" has no rendered markup\. Use get_component for its guidance/,
    ],
  ])("points %s, which has no render, at get_component", async (slug, message) => {
    read.mockRejectedValue(new NoGoldenMarkupError("none"));

    const result = await call({ slug });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(message);
  });

  it("returns isError for an unknown slug without rendering", async () => {
    const result = await call({ slug: "nope" });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/not found.*accordion/);
    expect(read).not.toHaveBeenCalled();
  });

  it.each(["landing", "landing-page"])(
    "points %s, a template, at get_template_markup without rendering",
    async (slug) => {
      const result = await call({ slug });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toBe(
        `"${slug}" is a page or form template, not a component. ` +
          'Use get_template_markup with slug "landing" for its markup.',
      );
      expect(read).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["references ./img/ assets", '<use href="./img/sprite.svg#info"></use>', true],
    ["has no ./img/ paths", golden.markup, false],
  ])("has the dev-asset note only when markup %s", async (_name, markup, hasNote) => {
    read.mockResolvedValue({ ...golden, markup });

    const result = await call({ slug: "accordion" });

    expect("note" in JSON.parse(result.content[0].text)).toBe(hasNote);
  });

  it("passes a render error's message on as an error result", async () => {
    read.mockRejectedValue(new Error('"usa-accordion" has no variant "nope". Available: x.'));

    const result = await call({ slug: "accordion", variant: "nope" });

    expect(result).toMatchObject({
      isError: true,
      content: [{ text: expect.stringMatching(/no variant "nope"/) }],
    });
  });
});
