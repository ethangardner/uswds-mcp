import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeFixtureStore } from "./test-support/fixture-store.js";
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

const storeOf = (tokens: DtcgToken[]) =>
  makeFixtureStore({ dtcgTokens: new Map(tokens.map((t) => [t.path, t])) });
const call = (args: unknown, store = storeOf(TOKENS)) => getTokenOverridesTool.handler(args, store);
const json = async (args: unknown, store?: ReturnType<typeof storeOf>) =>
  JSON.parse((await call(args, store)).content[0].text);

beforeEach(() => {
  vi.mocked(loadSettingDefaults).mockResolvedValue(
    new Map([
      ["$theme-color-primary", '"blue-60v"'],
      ["$theme-button-border-radius", '"md"'],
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
    const store = storeOf([
      {
        path: "body.font-size",
        tier: "theme",
        value: {},
        aliasOf: "type-scale.sm",
        sassVariable: "$theme-color-primary",
      },
    ]);

    expect((await json({ format: "scss", family: "body" }, store)).functions[0].call).toBe(
      'size("body", "sm")',
    );
  });

  it("leaves out the function list when too many tokens are selected", async () => {
    const many = Array.from({ length: MAX_FULL_RESULTS + 1 }, (_, i) => ({
      ...TOKENS[1],
      path: `button.r${i}`,
    }));
    const data = await json({ format: "scss" }, storeOf(many));

    expect(data.functions).toBeUndefined();
    expect(data.note).toContain("path");
  });

  it.each([[{}], [{ format: "less" }], [{ format: "scss", path: "" }]])(
    "rejects the invalid arguments %j",
    async (args) => {
      expect((await call(args)).isError).toBe(true);
    },
  );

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
