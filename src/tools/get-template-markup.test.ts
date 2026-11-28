import { describe, it, expect, beforeEach, vi } from "vitest";
import { getTemplateMarkupTool } from "./get-template-markup.js";
import { getTemplateTool } from "./get-template.js";
import { TOOLS } from "./index.js";
import { NoGoldenMarkupError, readGolden, variantsOf } from "../golden/markup.js";
import { buildComponent, buildTemplate, makeFixtureStore } from "./test-support/fixture-store.js";

vi.mock("../golden/markup.js", async (original) => ({
  ...(await original<typeof import("../golden/markup.js")>()),
  readGolden: vi.fn(),
  variantsOf: vi.fn(),
}));
const read = vi.mocked(readGolden);
const list = vi.mocked(variantsOf);

const VARIANTS = [
  "usa-landing",
  "usa-docs",
  "usa-error",
  "usa-error~lang-es",
  "usa-sign-in",
  "usa-sign-in~lang-es",
  "usa-sign-in--multiple",
  "usa-sign-in--multiple~lang-es",
];

const store = makeFixtureStore({
  templates: new Map(
    [
      buildTemplate("landing", { permalink: "/templates/landing-page/" }),
      buildTemplate("documentation"),
      buildTemplate("404"),
      buildTemplate("sign-in"),
      buildTemplate("multiple-sign-in", {
        permalink: "/templates/authentication-pages/multiple-sign-in-options/",
      }),
    ].map((t) => [t.slug, t]),
  ),
});
store.components.set(
  "side-navigation",
  buildComponent("side-navigation", { package: "usa-sidenav" }),
);

const call = async (args: unknown) => {
  const result = await getTemplateMarkupTool.run(args, store);
  return { ...result, text: result.content[0].text };
};

describe("get_template_markup", () => {
  beforeEach(() => {
    list.mockReset();
    list.mockResolvedValue(VARIANTS);
    read.mockReset();
    read.mockImplementation(async (pkg, opts) => ({
      package: pkg,
      variant: opts!.variant!,
      variants: VARIANTS,
      template: `packages/templates/${opts!.variant}.twig`,
      ref: "v3.14.0",
      markup: `<main>${opts!.variant}</main>\n`,
    }));
  });

  it("is registered in TOOLS and referenced by get_template", () => {
    expect(TOOLS).toContain(getTemplateMarkupTool);
    expect(getTemplateTool.description).toContain("get_template_markup");
  });

  it.each([
    ["landing", "landing", "usa-landing", ["usa-landing"]],
    ["landing-page", "landing", "usa-landing", ["usa-landing"]],
    ["docs", "documentation", "usa-docs", ["usa-docs"]],
    ["404", "404", "usa-error", ["usa-error", "usa-error~lang-es"]],
    ["sign-in", "sign-in", "usa-sign-in", ["usa-sign-in", "usa-sign-in~lang-es"]],
    [
      "multiple-sign-in-options",
      "multiple-sign-in",
      "usa-sign-in--multiple",
      ["usa-sign-in--multiple", "usa-sign-in--multiple~lang-es"],
    ],
  ])(
    "renders %s as template %s, base variant %s, offering only its own variants",
    async (slug, template, variant, availableVariants) => {
      const { text } = await call({ slug });

      expect(read.mock.calls).toEqual([["templates", { variant }]]);
      expect(JSON.parse(text)).toEqual({
        template,
        variant,
        templateFile: `packages/templates/${variant}.twig`,
        uswdsVersion: "v3.14.0",
        markup: `<main>${variant}</main>\n`,
        availableVariants,
      });
    },
  );

  it.each([
    ["404", "lang-es", "usa-error~lang-es"],
    ["sign-in", "usa-sign-in~lang-es", "usa-sign-in~lang-es"],
    ["multiple-sign-in", "lang-es", "usa-sign-in--multiple~lang-es"],
  ])("renders %s's variant %s as %s", async (slug, variant, id) => {
    const { text } = await call({ slug, variant });

    expect(read.mock.calls).toEqual([["templates", { variant: id }]]);
    expect(JSON.parse(text).variant).toBe(id);
  });

  it.each([
    ["landing", "multiple", "usa-landing"],
    ["landing", "lang-es", "usa-landing"],
    ["documentation", "usa-error", "usa-docs"],
    ["sign-in", "multiple", "usa-sign-in, usa-sign-in~lang-es"],
  ])(
    "refuses %s's variant %s, which belongs to another template or none",
    async (slug, variant, available) => {
      const result = await call({ slug, variant });

      expect(result.isError).toBe(true);
      expect(result.text).toBe(
        `Template "${slug}" has no variant "${variant}". Available: ${available}.`,
      );
      expect(read).not.toHaveBeenCalled();
    },
  );

  it("returns not found for an unknown template", async () => {
    const result = await call({ slug: "search-results" });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Template "search-results" not found');
  });

  it("notes that ./img/ asset paths need repointing when the markup has them", async () => {
    read.mockResolvedValue({
      package: "templates",
      variant: "usa-landing",
      variants: VARIANTS,
      template: "packages/templates/usa-landing.twig",
      ref: "v3.14.0",
      markup: '<img src="./img/logo.svg" alt="">\n',
    });

    const result = await call({ slug: "landing" });

    expect(JSON.parse(result.text).note).toMatch(/\.\/img\//);
  });

  it("has no dev-asset note when the markup has no ./img/ paths", async () => {
    const result = await call({ slug: "landing" });

    expect(JSON.parse(result.text)).not.toHaveProperty("note");
  });

  it.each([
    ["canonical slug", "accordion", "accordion"],
    ["case-insensitive slug", "ACCORDION", "accordion"],
    ["package name", "usa-accordion", "accordion"],
    ["package name without usa-", "sidenav", "side-navigation"],
  ])(
    "points a component's %s (%s) at get_component_markup without rendering",
    async (_label, slug, canonicalSlug) => {
      const result = await call({ slug });

      expect(result.isError).toBe(true);
      expect(result.text).toBe(
        `"${slug}" is a component, not a page or form template. ` +
          `Use get_component_markup with slug "${canonicalSlug}" for its markup.`,
      );
      expect(read).not.toHaveBeenCalled();
    },
  );

  it("says when the USWDS source renders no templates", async () => {
    list.mockRejectedValue(new NoGoldenMarkupError("none"));

    const result = await call({ slug: "landing" });

    expect(result.isError).toBe(true);
    expect(result.text).toBe("No rendered markup is available for templates.");
  });
});
