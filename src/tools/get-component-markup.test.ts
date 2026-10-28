import { describe, it, expect } from "vitest";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { getComponentTool } from "./get-component.js";
import { TOOLS } from "./index.js";
import { validate } from "../validator/index.js";
import type { Component, ContentStore } from "../types.js";

const store = {
  components: new Map(
    [
      ["accordion", "usa-accordion"],
      ["alert", "usa-alert"],
      ["button", "usa-button"],
      ["unrendered", "usa-unrendered"],
    ].map(([slug, pkg]) => [slug, { slug, package: pkg } as Component]),
  ),
} as ContentStore;

const call = (args: unknown) => getComponentMarkupTool.handler(args, store);
const payload = async (args: unknown) => JSON.parse((await call(args)).content[0].text);

describe("get_component_markup", () => {
  it("is registered, and get_component points agents at it", () => {
    expect(TOOLS).toContain(getComponentMarkupTool);
    expect(getComponentTool.description).toContain("get_component_markup");
  });

  it("tells agents to keep the structure, replace the content, and validate", () => {
    expect(getComponentMarkupTool.description).toMatch(/keep.*(classes|structure)/i);
    expect(getComponentMarkupTool.description).toContain("validate_markup");
  });

  it("returns the base variant's markup with its provenance and the other variants", async () => {
    expect(await payload({ slug: "accordion" })).toMatchObject({
      component: "accordion",
      package: "usa-accordion",
      variant: "usa-accordion",
      template: "packages/usa-accordion/src/usa-accordion.twig",
      uswdsVersion: expect.stringMatching(/^v\d/),
      markup: expect.stringContaining('class="usa-accordion'),
      availableVariants: expect.arrayContaining(["usa-accordion~bordered"]),
    });
  });

  it("returns the variant asked for", async () => {
    expect(await payload({ slug: "accordion", variant: "bordered" })).toMatchObject({
      variant: "usa-accordion~bordered",
      markup: expect.stringContaining("usa-accordion--bordered"),
    });
  });

  it.each(["accordion", "alert", "button"])(
    "returns %s markup the validator accepts",
    async (slug) => {
      const { markup } = await payload({ slug });
      const errors = (await validate(markup)).messages.filter((m) => m.severity === "error");

      expect(errors).toEqual([]);
    },
  );

  it("lists no known findings when the validator accepts the markup as it is", async () => {
    expect(await payload({ slug: "accordion" })).not.toHaveProperty("knownFindings");
  });

  it("lists the validator findings USWDS's own markup already has, and says to keep that markup", async () => {
    const result = await payload({ slug: "button", variant: "unstyled" });

    expect(result.knownFindings).toEqual([
      expect.objectContaining({ ruleId: "no-dup-class", line: expect.any(Number) }),
    ]);
    expect(result.note).toMatch(/validate_markup.*template.*keep/i);
  });

  it.each([
    [{ slug: "nope" }, /not found.*accordion/],
    [{ slug: "unrendered" }, /no golden markup.*get_component_source/i],
    [{ slug: "accordion", variant: "nope" }, /no variant "nope".*usa-accordion~bordered/],
    [{}, /slug/],
    [{ slug: 3 }, /slug/],
  ])("returns isError for %j", async (args, message) => {
    const result = await call(args);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(message);
  });
});
