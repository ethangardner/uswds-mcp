import { describe, it, expect } from "vitest";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getDesignTokensTool", () => {
  it("color with no subCategory returns only the semantic categories, omitting the system palette", () => {
    const result = getDesignTokensTool.handler({ category: "color" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(Object.keys(payload).sort()).toEqual(
      ["basic", "grayscale", "state", "theme", "required"].sort(),
    );
  });

  it("color subCategory 'system' with a '-vivid' family resolves the vivid grade token", () => {
    const result = getDesignTokensTool.handler(
      { category: "color", subCategory: "system", family: "blue-vivid" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload.tokens["blue-40v"]).toBe("#0050d8");
  });

  it("color subCategory 'system' with no family lists available families", () => {
    const result = getDesignTokensTool.handler(
      { category: "color", subCategory: "system" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload.availableFamilies).toEqual(["blue", "blue-vivid"]);
  });

  it("spacing with a subCategory returns just that subset", () => {
    const result = getDesignTokensTool.handler(
      { category: "spacing", subCategory: "positive" },
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload).toEqual({ "2": "1rem" });
  });

  it("non-branching categories return the raw token collection", () => {
    const result = getDesignTokensTool.handler({ category: "shadow" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload).toEqual([{ token: "shadow-1", value: "0 1px 2px rgba(0,0,0,.15)" }]);
  });

  it("throws for a category outside the fixed enum", () => {
    expect(() => getDesignTokensTool.handler({ category: "bogus" }, makeFixtureStore())).toThrow();
  });
});
