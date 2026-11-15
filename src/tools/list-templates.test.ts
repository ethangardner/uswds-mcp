import { describe, it, expect } from "vitest";
import { listTemplatesTool } from "./list-templates.js";
import { buildTemplate, makeFixtureStore } from "./test-support/fixture-store.js";
import type { ContentStore } from "../types.js";

const list = (args: unknown, store: ContentStore = makeFixtureStore()) =>
  listTemplatesTool.handler(args, store);
const slugs = (args: unknown, store?: ContentStore) =>
  JSON.parse(list(args, store).content[0].text).map((s: { slug: string }) => s.slug);

describe("listTemplatesTool", () => {
  it("sorts by category, then title", () => {
    const templates = [
      buildTemplate("b-page", { title: "B page" }),
      buildTemplate("z-form", { title: "Z form", category: "Form templates" }),
      buildTemplate("a-page", { title: "A page" }),
    ];
    const store = makeFixtureStore({ templates: new Map(templates.map((t) => [t.slug, t])) });

    expect(slugs({}, store)).toEqual(["z-form", "a-page", "b-page"]);
  });

  it.each([
    ["Page templates", ["landing"]],
    ["Form templates", ["address-form"]],
  ])("filters by the category %s", (category, expected) => {
    expect(slugs({ category })).toEqual(expected);
  });

  it("rejects a category that isn't one of the two", () => {
    expect(list({ category: "templates" }).isError).toBe(true);
  });

  it("only exposes summary fields", () => {
    const [summary] = JSON.parse(list({}).content[0].text);

    expect(Object.keys(summary).sort()).toEqual(
      ["category", "lead", "package", "permalink", "slug", "title"].sort(),
    );
  });
});
