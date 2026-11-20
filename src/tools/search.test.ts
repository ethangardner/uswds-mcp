import { describe, it, expect } from "vitest";
import { ZodError } from "zod";
import { searchTool } from "./search.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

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

  it("throws on a missing required query", () => {
    expect(() => searchTool.handler({}, makeFixtureStore())).toThrow();
  });
});
