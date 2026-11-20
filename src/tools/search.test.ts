import { describe, it, expect } from "vitest";
import { ZodError } from "zod";
import { searchTool } from "./search.js";
import { buildTemplate, makeFixtureStore } from "./test-support/fixture-store.js";
import type { ContentStore } from "../types.js";

/** Run search and parse its JSON payload. */
const run = (args: unknown, store: ContentStore = makeFixtureStore()) =>
  JSON.parse(searchTool.handler(args, store).content[0].text);
const slugs = (items: Array<{ slug: string }>) => items.map((s) => s.slug);

describe("searchTool", () => {
  it("defaults to type 'all' and limit 10 when omitted", () => {
    const result = searchTool.handler({ query: "a" }, makeFixtureStore());
    const results = JSON.parse(result.content[0].text);

    const types = new Set(results.map((r: { type: string }) => r.type));
    expect(types.size).toBeGreaterThan(1);
    expect(results.length).toBeLessThanOrEqual(10);
  });

  it("respects an explicit limit", () => {
    const result = searchTool.handler({ query: "a", limit: 2 }, makeFixtureStore());
    const results = JSON.parse(result.content[0].text);

    expect(results.length).toBeLessThanOrEqual(2);
  });

  it("filters by type", () => {
    const result = searchTool.handler({ query: "a", type: "pattern" }, makeFixtureStore());
    const results = JSON.parse(result.content[0].text);

    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r: { type: string }) => r.type === "pattern")).toBe(true);

    const templateResult = searchTool.handler(
      { query: "landing", type: "template" },
      makeFixtureStore(),
    );
    const templateResults = JSON.parse(templateResult.content[0].text);
    expect(templateResults.length).toBeGreaterThan(0);
    expect(templateResults[0].type).toBe("template");
    expect(templateResults[0].slug).toBe("landing");
  });

  it("rejects the removed 'setting' type", () => {
    expect(() => searchTool.handler({ query: "a", type: "setting" }, makeFixtureStore())).toThrow(
      ZodError,
    );
  });
});

describe("searchTool with no query lists every item of the type", () => {
  it.each([{}, { query: "" }, { query: "  " }])(
    "lists every type, keyed by type, for %o",
    (args) => {
      expect(Object.keys(run(args))).toEqual(["component", "template", "pattern", "utility"]);
    },
  );

  it("lists only the requested type, and ignores limit", () => {
    const listing = run({ type: "component", limit: 1 });

    expect(Object.keys(listing)).toEqual(["component"]);
    expect(listing.component).toHaveLength(2);
  });

  it("lists components by title, with summary fields only", () => {
    const { component } = run({ type: "component" });

    expect(slugs(component)).toEqual(["accordion", "button"]);
    expect(Object.keys(component[0]).sort()).toEqual(
      ["lead", "package", "permalink", "slug", "status", "title"].sort(),
    );
  });

  it("lists patterns by subCategory, then title, with summary fields only", () => {
    // Retitled so title order is the reverse of subCategory order ("Account creation" < "Feedback"),
    // plus one with no subCategory, which sorts first.
    const fixtures = [...makeFixtureStore().patterns.values()];
    const patterns = [
      ...fixtures.map((p) => ({ ...p, title: p.subCategory === "Feedback" ? "A" : "Z" })),
      { ...fixtures[0], slug: "no-sub", title: "M", subCategory: undefined },
    ];
    const store = makeFixtureStore({ patterns: new Map(patterns.map((p) => [p.slug, p])) });
    const { pattern } = run({ type: "pattern" }, store);

    expect(slugs(pattern)).toEqual(["no-sub", "create-account", "report-a-problem"]);
    expect(Object.keys(pattern[1]).sort()).toEqual(
      ["category", "lead", "permalink", "slug", "story", "subCategory", "title"].sort(),
    );
  });

  it("lists templates by category, then title, with summary fields only", () => {
    const templates = [
      buildTemplate("b-page", { title: "B page" }),
      buildTemplate("z-form", { title: "Z form", category: "Form templates" }),
      buildTemplate("a-page", { title: "A page" }),
    ];
    const store = makeFixtureStore({ templates: new Map(templates.map((t) => [t.slug, t])) });

    expect(slugs(run({ type: "template" }, store).template)).toEqual([
      "z-form",
      "a-page",
      "b-page",
    ]);
    expect(Object.keys(run({ type: "template" }).template[0]).sort()).toEqual(
      ["category", "lead", "package", "permalink", "slug", "title"].sort(),
    );
  });

  it("lists full utility entries by title", () => {
    const [border] = makeFixtureStore().utilities.values();
    const zeta = { ...border, slug: "zeta", title: "Zeta" };
    const store = makeFixtureStore({
      utilities: new Map([
        ["zeta", zeta],
        ["border", border],
      ]),
    });
    const { utility } = run({ type: "utility" }, store);

    expect(slugs(utility)).toEqual(["border", "zeta"]);
    expect(utility[0].utilities[0].var).toBe("$theme-border-width");
  });
});
