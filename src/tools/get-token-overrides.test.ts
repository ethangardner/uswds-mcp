import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildDtcgStore, makeFixtureStore } from "./test-support/fixture-store.js";
import { MAX_FULL_RESULTS } from "./get-dtcg-tokens.js";
import type { DtcgToken } from "../types.js";

vi.mock("../lib/uswds-setting-defaults.js", () => ({ loadSettingDefaults: vi.fn() }));
const { loadSettingDefaults } = await import("../lib/uswds-setting-defaults.js");
const { getTokenOverridesTool } = await import("./get-token-overrides.js");

const TOKENS: DtcgToken[] = [
  {
    path: "color.primary",
    tier: "theme",
    value: {},
    aliasOf: "color.red.vivid.60",
    sassVariable: "$theme-color-primary",
  },
  {
    path: "button.border-radius",
    tier: "component",
    value: {},
    aliasOf: "border-radius.md",
    sassVariable: "$theme-button-border-radius",
  },
];

const call = (args: unknown, store = buildDtcgStore(TOKENS)) =>
  getTokenOverridesTool.handler(args, store);
const json = async (args: unknown, store?: ReturnType<typeof buildDtcgStore>) =>
  JSON.parse((await call(args, store)).content[0].text);

beforeEach(() => {
  vi.mocked(loadSettingDefaults).mockResolvedValue(
    new Map([
      ["$theme-color-primary", '"blue-60v"'],
      ["$theme-button-border-radius", '"md"'],
      ["$theme-body-font-size", '"sm"'],
    ]),
  );
});

describe("getTokenOverridesTool", () => {
  it("returns the @use block, the overrides and the function calls", async () => {
    expect(await json({ format: "scss" })).toMatchObject({
      format: "scss",
      code: '@use "uswds" with (\n  $theme-color-primary: "red-60v"\n);',
      overrides: [{ setting: "$theme-color-primary", value: '"red-60v"' }],
      functions: [{ call: 'color("primary")' }, { call: 'radius("md")' }],
      fallbacks: [],
      warnings: [],
    });
  });

  it.each([
    [{ format: "scss", tier: "component" }, ["button.border-radius"]],
    [{ format: "scss", path: "color" }, ["color.primary"]],
  ])("limits the tokens to %j", async (args, expected) => {
    expect((await json(args)).functions.map((f: { token: string }) => f.token)).toEqual(expected);
  });

  it("passes the family through to size() calls", async () => {
    const store = buildDtcgStore([
      {
        path: "body.font-size",
        tier: "theme",
        value: {},
        aliasOf: "type-scale.sm",
        sassVariable: "$theme-body-font-size",
      },
    ]);

    expect((await json({ format: "scss", family: "body" }, store)).functions[0].call).toBe(
      'size("body", "sm")',
    );
  });

  it.each([
    [MAX_FULL_RESULTS, true],
    [MAX_FULL_RESULTS + 1, false],
  ])("lists function calls for %i selected tokens: %s", async (count, listed) => {
    const many = Array.from({ length: count }, (_, i) => ({ ...TOKENS[1], path: `button.r${i}` }));
    const data = await json({ format: "scss" }, buildDtcgStore(many));

    expect(data.functions !== undefined).toBe(listed);
    expect(data.note === undefined).toBe(listed);
  });

  it.each([[{ path: "buton" }], [{ tier: "system" }]])(
    "reports %j, which selects no settings, as an error",
    async (filter) => {
      const result = await call({ format: "scss", ...filter });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("No theme, state or component tokens");
    },
  );

  it.each([
    [{}],
    [{ format: "less" }],
    [{ format: "scss", path: "" }],
    [{ format: "scss", family: "source-sans-pro" }],
  ])("rejects the invalid arguments %j", async (args) => {
    expect((await call(args)).isError).toBe(true);
  });

  describe("format css", () => {
    it("returns a :root block, its declarations, and the properties it references", async () => {
      const md = { path: "border-radius.md", tier: "theme", value: { value: 0.25, unit: "rem" } };
      const store = buildDtcgStore([...TOKENS, md]);
      const name = "--usa-theme-button-border-radius";
      const value = "var(--usa-theme-border-radius-md)";

      expect(await json({ format: "css", path: "button" }, store)).toEqual({
        format: "css",
        code: `:root {\n  ${name}: ${value};\n}`,
        declarations: [{ token: "button.border-radius", name, value }],
        requires: ["--usa-theme-border-radius-md"],
      });
    });

    it("doesn't need the USWDS source", async () => {
      vi.mocked(loadSettingDefaults).mockRejectedValue(new Error("no checkout"));

      expect((await call({ format: "css", path: "button" })).isError).toBeUndefined();
    });

    it("reports a filter that matches nothing as an error", async () => {
      const result = await call({ format: "css", path: "buton" });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("No DTCG tokens match");
    });

    it.each([
      [MAX_FULL_RESULTS, true],
      [MAX_FULL_RESULTS + 1, false],
    ])("writes the block for %i selected tokens: %s", async (count, written) => {
      const many = Array.from({ length: count }, (_, i) => ({
        ...TOKENS[1],
        path: `button.r${i}`,
      }));
      const data = await json({ format: "css" }, buildDtcgStore(many));

      expect(data.code !== undefined).toBe(written);
      expect(data.note === undefined).toBe(written);
    });
  });

  it("names the env var when no DTCG package is loaded", async () => {
    const result = await call({ format: "scss" }, makeFixtureStore({ dtcgTokens: null }));

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("USWDS_DTCG_TOKENS_ROOT");
  });

  it("reports when USWDS setting defaults can't be read", async () => {
    vi.mocked(loadSettingDefaults).mockRejectedValue(new Error("no checkout"));
    const result = await call({ format: "scss" });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("USWDS_SOURCE_ROOT");
  });
});
