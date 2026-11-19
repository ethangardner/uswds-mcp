import { describe, it, expect } from "vitest";
import { getDtcgTokensTool, MAX_FULL_RESULTS } from "./get-dtcg-tokens.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { DtcgToken } from "../types.js";

const TOKENS: DtcgToken[] = [
  { path: "color.blue.vivid.60", tier: "system", value: { hex: "#0050d8" } },
  { path: "color.primary-dark", tier: "theme", value: { hex: "#1a4480" } },
  {
    path: "color.primary",
    tier: "theme",
    value: { hex: "#0050d8" },
    aliasOf: "color.blue.vivid.60",
    sassVariable: "$theme-color-primary",
  },
  { path: "color.error", tier: "state", value: { hex: "#d54309" } },
  { path: "button.background", tier: "component", value: { hex: "#0050d8" } },
  { path: "legacy.gap", value: "1rem" },
];

const storeOf = (tokens: DtcgToken[]) =>
  makeFixtureStore({ dtcgTokens: new Map(tokens.map((t) => [t.path, t])) });
const store = storeOf(TOKENS);
const call = (args: unknown, s = store) => getDtcgTokensTool.handler(args, s);
const json = (args: unknown, s = store) => JSON.parse(call(args, s).content[0].text);
const paths = (args: unknown) => json(args).map((t: DtcgToken) => t.path);

describe("getDtcgTokensTool", () => {
  it("names the env var when no DTCG package is loaded", () => {
    const result = call({ tier: "theme" }, makeFixtureStore({ dtcgTokens: null }));

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("USWDS_DTCG_TOKENS_ROOT");
  });

  it("lists each tier's top-level groups when no filter is given", () => {
    expect(json({})).toEqual({
      groups: {
        system: ["color"],
        theme: ["color"],
        state: ["color"],
        component: ["button"],
        untiered: ["legacy"],
      },
    });
  });

  it.each([
    [{ tier: "theme" }, ["color.primary-dark", "color.primary"]],
    [{ path: "color.primary" }, ["color.primary"]],
    [
      { path: "color" },
      ["color.blue.vivid.60", "color.primary-dark", "color.primary", "color.error"],
    ],
    [{ sassVariable: "$theme-color-primary" }, ["color.primary"]],
  ])("filters by %j", (args, expected) => {
    expect(paths(args)).toEqual(expected);
  });

  it("returns the full token record", () => {
    expect(json({ path: "color.primary" })).toEqual([TOKENS[2]]);
  });

  it("reports a filter that matches nothing as an error, with a hint", () => {
    const result = call({ sassVariable: "theme-color-primary" });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No DTCG tokens match");
  });

  it("returns only paths when a filter matches too many tokens to list in full", () => {
    const many = Array.from({ length: MAX_FULL_RESULTS + 1 }, (_, i) => ({
      path: `size.${i}`,
      tier: "system",
      value: i,
    }));

    expect(json({ path: "size" }, storeOf(many))).toEqual({
      count: MAX_FULL_RESULTS + 1,
      paths: many.map((t) => t.path),
      note: expect.stringContaining("narrower path"),
    });
  });

  it.each([[{ tier: "brand" }], [{ path: "" }]])("rejects the invalid argument %j", (args) => {
    expect(call(args).isError).toBe(true);
  });
});
