import { describe, it, expect } from "vitest";
import { listPatternsTool } from "./list-patterns.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("listPatternsTool", () => {
  it("sorts by subCategory then title, and exposes only summary fields", () => {
    const result = listPatternsTool.handler({}, makeFixtureStore());
    const summaries = JSON.parse(result.content[0].text);

    // "Account creation" sorts before "Feedback"
    expect(summaries.map((s: { slug: string }) => s.slug)).toEqual([
      "create-account",
      "report-a-problem",
    ]);
    expect(Object.keys(summaries[0]).sort()).toEqual(
      ["category", "lead", "permalink", "slug", "story", "subCategory", "title"].sort(),
    );
  });
});
