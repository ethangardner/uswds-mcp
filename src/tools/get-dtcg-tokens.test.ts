import { describe, it, expect } from "vitest";
import { getDtcgTokensTool } from "./get-dtcg-tokens.js";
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
];

const store = makeFixtureStore({ dtcgTokens: new Map(TOKENS.map((t) => [t.path, t])) });
const call = (args: unknown, s = store) => getDtcgTokensTool.handler(args, s);
const paths = (args: unknown) =>
  JSON.parse(call(args).content[0].text).map((t: DtcgToken) => t.path);

describe("getDtcgTokensTool", () => {
  it("names the env var when no DTCG package is loaded", () => {
    const result = call({ tier: "theme" }, makeFixtureStore({ dtcgTokens: null }));

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("USWDS_DTCG_TOKENS_ROOT");
  });

  it("lists each tier's top-level groups when no filter is given", () => {
    expect(JSON.parse(call({}).content[0].text)).toEqual({
      groups: { system: ["color"], theme: ["color"], state: ["color"], component: ["button"] },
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
    [{ tier: "system", path: "color.primary" }, []],
  ])("filters by %j", (args, expected) => {
    expect(paths(args)).toEqual(expected);
  });

  it("returns the full token record", () => {
    expect(JSON.parse(call({ path: "color.primary" }).content[0].text)).toEqual([TOKENS[2]]);
  });

  it("rejects an unknown tier", () => {
    expect(call({ tier: "brand" }).isError).toBe(true);
  });
});
