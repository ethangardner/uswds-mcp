import { describe, it, expect } from "vitest";
import { search, makeExcerpt } from "./search-index.js";
import type { SearchDocument } from "../types.js";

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
