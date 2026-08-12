import { describe, it, expect } from "vitest";
import { listComponentsTool } from "./list-components.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("listComponentsTool", () => {
  it("returns component summaries sorted alphabetically by title", () => {
    const result = listComponentsTool.handler({}, makeFixtureStore());
    const summaries = JSON.parse(result.content[0].text);

    expect(summaries.map((s: { slug: string }) => s.slug)).toEqual(["accordion", "button"]);
  });

  it("only exposes summary fields, not guidance/settings/variants", () => {
    const result = listComponentsTool.handler({}, makeFixtureStore());
    const summaries = JSON.parse(result.content[0].text);

    expect(Object.keys(summaries[0]).sort()).toEqual(
      ["lead", "package", "permalink", "slug", "status", "title"].sort(),
    );
  });
});
