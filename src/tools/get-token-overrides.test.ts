import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildDtcgStore, makeFixtureStore } from "./test-support/fixture-store.js";
import { MAX_FULL_RESULTS } from "./get-dtcg-tokens.js";
import type { DtcgToken } from "../types.js";

vi.mock("../lib/uswds-setting-defaults.js", () => ({ loadSettingDefaults: vi.fn() }));
const { loadSettingDefaults } = await import("../lib/uswds-setting-defaults.js");
const { getTokenOverridesTool, MAX_CSS_RESULTS } = await import("./get-token-overrides.js");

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
    [{}],
    [{ format: "less" }],
    [{ format: "scss", path: "" }],
    [{ format: "scss", family: "source-sans-pro" }],
  ])("rejects the invalid arguments %j", async (args) => {
    expect((await call(args)).isError).toBe(true);
  });

  describe.each([
    ["scss", "functions", MAX_FULL_RESULTS],
    ["css", "code", MAX_CSS_RESULTS],
  ])("format %s", (format, listedKey, max) => {
    it.each([
      [max, true],
      [max + 1, false],
    ])(`lists ${listedKey} for %i selected tokens: %s`, async (count, listed) => {
      const many = Array.from({ length: count }, (_, i) => ({
        ...TOKENS[1],
        path: `button.r${i}`,
        aliasOf: undefined,
        type: "number",
        value: i,
      }));
      const data = await json({ format }, buildDtcgStore(many));

      expect(data[listedKey] !== undefined).toBe(listed);
      expect(data.note === undefined).toBe(listed);
      if (!listed) expect(data.note).toContain('"button"');
    });
  });

  it.each([
    ["scss", { path: "buton" }, "No theme, state or component tokens"],
    ["scss", { tier: "system" }, "No theme, state or component tokens"],
    ["css", { path: "buton" }, "No DTCG tokens match"],
  ])("reports a %s selection of %j as an error", async (format, filter, message) => {
    const result = await call({ format, ...filter });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain(message);
  });

  describe("format css", () => {
    const md = { path: "border-radius.md", tier: "theme", value: { value: 0.25, unit: "rem" } };
    const store = buildDtcgStore([...TOKENS, md]);

    it("returns a :root block and the properties it references", async () => {
      expect(await json({ format: "css", path: "button" }, store)).toEqual({
        format: "css",
        code: ":root {\n  --usa-theme-button-border-radius: var(--usa-theme-border-radius-md);\n}",
        requires: ["--usa-theme-border-radius-md"],
      });
    });

    it("rejects family, which only scss uses", async () => {
      const result = await call({ format: "css", path: "button", family: "body" }, store);

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("`family` applies only to format 'scss'");
    });

    it("doesn't need the USWDS source", async () => {
      vi.mocked(loadSettingDefaults).mockRejectedValue(new Error("no checkout"));

      expect((await call({ format: "css", path: "button" }, store)).isError).toBeUndefined();
    });

    it("reports a value it can't write as CSS", async () => {
      const curve = {
        path: "ease.out",
        tier: "system",
        type: "cubicBezier",
        value: [0.4, 0, 0.2, 1],
      };
      const result = await call({ format: "css", path: "ease" }, buildDtcgStore([curve]));

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("ease.out: can't write a cubicBezier value");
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
