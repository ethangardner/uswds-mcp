import { describe, it, expect } from "vitest";
import { searchTool } from "./search.js";
import { buildTemplate, makeFixtureStore } from "./test-support/fixture-store.js";
import { CONTENT_TYPES, type ContentStore, type ItemSummary } from "../types.js";

/** Run search through the same validating entry point the server uses, and parse its JSON payload. */
const run = (args: unknown, store: ContentStore = makeFixtureStore()) =>
  JSON.parse(searchTool.run(args, store).content[0].text);
const slugs = (items: Array<{ slug: string }>) => items.map((s) => s.slug);
/** The fields a summary listing keeps from an item. */
const summaryOf = ({ slug, title, lead, permalink }: ItemSummary) => ({
  slug,
  title,
  lead,
  permalink,
});

describe("searchTool", () => {
  it("defaults to type 'all' and limit 10 when omitted", () => {
    const results = run({ query: "a" });

    expect(new Set(results.map((r: { type: string }) => r.type)).size).toBeGreaterThan(1);
    expect(results.length).toBeLessThanOrEqual(10);
  });

  it("respects an explicit limit", () => {
    expect(run({ query: "a", limit: 2 }).length).toBeLessThanOrEqual(2);
  });

  it("filters by type", () => {
    const results = run({ query: "a", type: "pattern" });

    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r: { type: string }) => r.type === "pattern")).toBe(true);
  });

  it.each([
    ["landing", "template", "landing"],
    ["magic number", "color-guidance", "overview"],
  ])("ranks %j first among %s results as %s", (query, type, slug) => {
    expect(run({ query, type })[0]).toMatchObject({ type, slug });
  });

  it("rejects the removed 'setting' type", () => {
    const result = searchTool.run({ query: "a", type: "setting" }, makeFixtureStore());

    expect(result).toMatchObject({
      isError: true,
      content: [{ text: expect.stringMatching(/^type/) }],
    });
  });
});

describe("searchTool with no query lists every item of the type", () => {
  it.each([{}, { query: "" }, { query: "  " }])(
    "lists every type, keyed by type, for %o",
    (args) => {
      expect(Object.keys(run(args))).toEqual([...CONTENT_TYPES]);
    },
  );

  it("lists utilities as summaries when listing every type, to keep that response small", () => {
    const [border] = makeFixtureStore().utilities.values();

    expect(run({}).utility).toEqual([summaryOf(border)]);
  });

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

  it("lists utility entries by title with their utilities, not their classes", () => {
    const [border] = makeFixtureStore().utilities.values();
    const zeta = { ...border, slug: "zeta", title: "Zeta" };
    const store = makeFixtureStore({
      utilities: new Map([
        ["zeta", zeta],
        ["border", border],
      ]),
    });
    const result = searchTool.run({ type: "utility" }, store).content[0].text;
    const listed = [border, zeta].map(({ classes: _classes, ...utility }) => utility);

    expect(result).toBe(JSON.stringify({ utility: listed }, null, 2));
  });

  it("lists color guidance pages by title", () => {
    const listing = run({ type: "color-guidance" })["color-guidance"];

    const landing = makeFixtureStore().colorGuidance.get("landing")!;

    expect(slugs(listing)).toEqual(["landing", "system-tokens", "overview"]);
    expect(listing[0]).toEqual(summaryOf(landing));
  });
});
