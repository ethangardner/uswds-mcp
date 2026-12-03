import { describe, it, expect } from "vitest";
import { buildSearchIndex, search, makeExcerpt } from "./search-index.js";
import type { SearchDocument } from "../types.js";
import { buildTemplate, makeFixtureStore } from "../tools/test-support/fixture-store.js";

const DOCS: SearchDocument[] = [
  {
    type: "component",
    slug: "title-match",
    title: "Accordion",
    permalink: "/a/",
    titleText: "accordion",
    leadText: "an unrelated lead.",
    bodyText: "an unrelated body.",
    rawBody: "An unrelated body.",
  },
  {
    type: "component",
    slug: "body-match",
    title: "Something else",
    permalink: "/b/",
    titleText: "something else",
    leadText: "an unrelated lead.",
    bodyText: "mentions accordion once in passing.",
    rawBody: "Mentions accordion once in passing.",
  },
  {
    type: "pattern",
    slug: "no-match",
    title: "Totally unrelated",
    permalink: "/c/",
    titleText: "totally unrelated",
    leadText: "nothing here.",
    bodyText: "nothing here either.",
    rawBody: "Nothing here either.",
  },
];

describe("search (ranking)", () => {
  it("scores a title match higher than a body-only match, and excludes non-matches", () => {
    const results = search(DOCS, "accordion");

    expect(results.map((r) => r.slug)).toEqual(["title-match", "body-match"]);
    expect(results[0].score).toBeGreaterThan(results[1].score);
  });

  it("truncates to the requested limit after sorting", () => {
    const results = search(DOCS, "accordion", "all", 1);
    expect(results).toEqual([expect.objectContaining({ slug: "title-match" })]);
  });

  it("filters by content type", () => {
    const results = search(DOCS, "totally", "pattern");
    expect(results.map((r) => r.slug)).toEqual(["no-match"]);
  });
});

describe("buildSearchIndex (templates)", () => {
  const indexWith = (...templates: ReturnType<typeof buildTemplate>[]) =>
    buildSearchIndex(makeFixtureStore({ templates: new Map(templates.map((t) => [t.slug, t])) }));

  it("indexes a template's guidance, additional sections and components used", () => {
    const [doc] = indexWith(
      buildTemplate("landing", {
        title: "Landing page",
        lead: "A first impression.",
        guidance: { about: "About text.", usability: "Usability text." },
        additionalGuidance: [{ heading: "Component definitions", content: "Hero means x." }],
        componentsUsed: ["Header", "Hero"],
      }),
    ).filter((d) => d.type === "template");

    expect(doc).toMatchObject({
      type: "template",
      slug: "landing",
      titleText: "landing page",
      leadText: "a first impression.",
      rawBody: "About text.\n\nUsability text.\n\nHero means x.\n\nHeader Hero",
    });
  });

  it("ranks a component ahead of a template that scores the same", () => {
    const index = indexWith(
      buildTemplate("accordion-page", {
        title: "Accordion",
        lead: "Accordions allow users to control the visibility of sections of content.",
        guidance: { about: "Uses an accordion." },
      }),
    );

    expect(search(index, "accordion").map((r) => r.type)).toEqual(["component", "template"]);
  });
});

describe("buildSearchIndex (color guidance)", () => {
  it("indexes the guidance body so magic-number searches find the overview", () => {
    const index = buildSearchIndex(makeFixtureStore());

    expect(search(index, "magic number", "color-guidance")[0]).toMatchObject({
      type: "color-guidance",
      slug: "overview",
    });
  });

  it("scores topic headings at every level as lead text, but not navigation headings or code", () => {
    const overview = makeFixtureStore().colorGuidance.get("overview")!;
    const body = [
      "## Introduction",
      "### Accessible color pairings",
      "#### Contrast examples",
      "```",
      "## Not a heading",
      "```",
      "## Further reading",
      "## Tools",
    ].join("\n");
    const store = makeFixtureStore({
      colorGuidance: new Map([["overview", { ...overview, lead: "Lead.", body }]]),
    });

    expect(buildSearchIndex(store).find((d) => d.type === "color-guidance")?.leadText).toBe(
      "lead. accessible color pairings contrast examples",
    );
  });

  it("ranks a color page by its headings above a pattern whose lead mentions the query", () => {
    const store = makeFixtureStore();
    const pattern = store.patterns.get("create-account")!;
    store.patterns.set("ssn", { ...pattern, slug: "ssn", lead: "Never ask for a magic number." });

    expect(search(buildSearchIndex(store), "magic number")[0].slug).toBe("overview");
  });
});

describe("makeExcerpt", () => {
  it("returns the plain start of the text with no leading ellipsis when the match is near the start", () => {
    const excerpt = makeExcerpt("accordion content goes here and continues on for a while", [
      "accordion",
    ]);
    expect(excerpt.startsWith("...")).toBe(false);
  });

  it("adds a leading ellipsis when the match starts well past the beginning of the text", () => {
    const text = "x".repeat(100) + " accordion " + "y".repeat(100);
    const excerpt = makeExcerpt(text, ["accordion"]);
    expect(excerpt.startsWith("...")).toBe(true);
  });

  it("falls back to a truncated prefix when no term matches", () => {
    const text = "y".repeat(300);
    const excerpt = makeExcerpt(text, ["nomatch"]);
    expect(excerpt.endsWith("...")).toBe(true);
    expect(excerpt.length).toBeLessThan(text.length);
  });
});
