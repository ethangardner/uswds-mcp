import { describe, it, expect } from "vitest";
import { buildSassOverrides, sassCall, sassValue } from "./dtcg-to-sass.js";
import type { DtcgToken } from "../types.js";

describe("sassValue: the USWDS setting value for a referenced token", () => {
  it.each([
    ["color.blue.vivid.60", '"blue-60v"'],
    ["color.blue-cool.vivid.5", '"blue-cool-5v"'],
    ["color.blue.10", '"blue-10"'],
    ["color.base-lightest", '"base-lightest"'],
    ["color.white", '"white"'],
    ["color.base-ink", '"ink"'],
    ["color.gray.100", '"black"'],
    ["spacing.05", "0.5"],
    ["spacing.105", "1.5"],
    ["spacing.205", "2.5"],
    ["spacing.0", "0"],
    ["spacing.4", "4"],
    ["spacing.1px", '"1px"'],
    ["spacing.card-lg", '"card-lg"'],
    ["spacing.mobile-lg", '"mobile-lg"'],
    ["border-radius.md", '"md"'],
    ["border-radius.0", "0"],
    ["font-role.ui", '"ui"'],
    ["font-type.sans", '"sans"'],
    ["font-family.source-sans-pro", '"source-sans-pro"'],
    ["type-scale.sm", '"sm"'],
    ["type-scale.3xs", '"3xs"'],
    ["line-height.5", "5"],
    ["font-weight.700", "700"],
    ["font-size.12", "12"],
    ["measure.smaller", "1"],
    ["measure.large", "4"],
    ["measure.largest", "6"],
    ["measure.none", '"none"'],
    ["breakpoint.tablet", '"tablet"'],
    ["border-style.solid", "solid"],
  ])("%s → %s", (path, expected) => {
    expect(sassValue(path)).toBe(expected);
  });

  it.each([
    ["spacing.1em"],
    ["spacing.105em"],
    ["spacing.neg-1px"],
    ["shadow.1"],
    ["measure.huge"],
  ])("has no USWDS token for %s", (path) => {
    expect(sassValue(path)).toBeUndefined();
  });
});

describe("sassCall: the USWDS function call for custom styles", () => {
  it.each([
    ["color.primary", undefined, 'color("primary")'],
    ["color.red-warm.vivid.50", undefined, 'color("red-warm-50v")'],
    ["color.base-ink", undefined, 'color("ink")'],
    ["spacing.2", undefined, "units(2)"],
    ["spacing.05", undefined, "units(0.5)"],
    ["spacing.2px", undefined, 'units("2px")'],
    ["breakpoint.tablet", undefined, 'units("tablet")'],
    ["border-radius.md", undefined, 'radius("md")'],
    ["border-radius.0", undefined, "radius(0)"],
    ["color.gray.100", undefined, 'color("black")'],
    ["spacing.neg-1px", undefined, 'units("neg-1px")'],
    ["font-role.ui", undefined, 'family("ui")'],
    ["font-type.serif", undefined, 'family("serif")'],
    ["font-weight.bold", undefined, 'font-weight("bold")'],
    ["font-weight.700", undefined, "font-weight(700)"],
    ["measure.large", undefined, "measure(4)"],
    ["type-scale.sm", "body", 'size("body", "sm")'],
    ["line-height.3", "ui", 'line-height("ui", 3)'],
  ])("%s (family %s) → %s", (path, family, expected) => {
    expect(sassCall(path, family)).toBe(expected);
  });

  it.each([
    ["type-scale.sm"],
    ["line-height.3"],
    ["font-family.merriweather"],
    ["font-size.12"],
    ["border-style.solid"],
    ["spacing.1em"],
  ])("has no call for %s without more context", (path) => {
    expect(sassCall(path)).toBeNull();
  });
});

const token = (
  path: string,
  tier: string,
  sassVariable: string,
  aliasOf?: string,
  value?: unknown,
) => ({ path, tier, sassVariable, aliasOf, value }) as DtcgToken;

const DEFAULTS = new Map([
  ["$theme-color-primary", '"blue-60v"'],
  ["$theme-button-border-radius", '"md"'],
  ["$theme-accordion-border-width", "0.5"],
  ["$theme-input-tile-border-width", "2px"],
  ["$theme-in-page-nav-bar-width", '"05"'],
  ["$theme-text-color", '"ink"'],
  ["$theme-header-logo-text-width", "33%"],
  ["$theme-paragraph-margin-top", "1em"],
  ["$theme-megamenu-columns", "3"],
  ["$theme-body-font-size", '"sm"'],
]);

describe("buildSassOverrides", () => {
  const primary = token("color.primary", "theme", "$theme-color-primary", "color.red.vivid.60");
  const radius = token(
    "button.border-radius",
    "component",
    "$theme-button-border-radius",
    "border-radius.md",
  );

  it("emits only the settings whose value differs from the USWDS default", () => {
    const result = buildSassOverrides([primary, radius], DEFAULTS);

    expect(result.overrides).toEqual([
      {
        token: "color.primary",
        setting: "$theme-color-primary",
        value: '"red-60v"',
        default: '"blue-60v"',
      },
    ]);
    expect(result.code).toBe('@use "uswds" with (\n  $theme-color-primary: "red-60v"\n);');
  });

  it.each([
    [
      "0.5 against 0.5",
      token("accordion.border-width", "component", "$theme-accordion-border-width", "spacing.05"),
    ],
    [
      '"2px" against 2px',
      token(
        "input.tile-border-width",
        "component",
        "$theme-input-tile-border-width",
        "spacing.2px",
      ),
    ],
    [
      '0.5 against "05"',
      token("in-page-nav.bar-width", "component", "$theme-in-page-nav-bar-width", "spacing.05"),
    ],
    [
      'base-ink, which USWDS calls "ink"',
      token("text.color", "theme", "$theme-text-color", "color.base-ink"),
    ],
  ])("treats %s as unchanged", (_, t) => {
    expect(buildSassOverrides([t], DEFAULTS).overrides).toEqual([]);
  });

  it("separates several overrides with commas", () => {
    const red = token("color.primary-dark", "theme", "$theme-color-primary", "color.red.vivid.70");
    const pill = token(
      "button.border-radius",
      "component",
      "$theme-button-border-radius",
      "border-radius.lg",
    );

    expect(buildSassOverrides([red, pill], DEFAULTS).code).toBe(
      '@use "uswds" with (\n  $theme-color-primary: "red-70v",\n  $theme-button-border-radius: "lg"\n);',
    );
  });

  it("says so when nothing differs", () => {
    expect(buildSassOverrides([radius], DEFAULTS).code).toBe(
      "// Every setting matches the USWDS default; no overrides needed.",
    );
  });

  it.each([
    [
      "a literal value",
      token("header.logo-text-width", "component", "$theme-header-logo-text-width", undefined, {
        value: 33,
        unit: "%",
      }),
      { value: 33, unit: "%" },
      "33%",
    ],
    [
      "an alias with no USWDS token",
      token("paragraph.margin-top", "theme", "$theme-paragraph-margin-top", "spacing.1em", {
        value: 1,
        unit: "em",
      }),
      "{spacing.1em}",
      "1em",
    ],
  ])("falls back to the USWDS default for %s", (_, t, forkValue, def) => {
    const result = buildSassOverrides([t], DEFAULTS);

    expect(result.overrides).toEqual([]);
    expect(result.fallbacks).toEqual([
      { token: t.path, setting: t.sassVariable, forkValue, default: def },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    [
      "a literal",
      token("megamenu.columns", "component", "$theme-megamenu-columns", undefined, 4),
      "4",
      "3",
    ],
    [
      "an alias with no USWDS token",
      token("paragraph.margin-top", "theme", "$theme-paragraph-margin-top", "spacing.2em", {
        value: 2,
        unit: "em",
      }),
      "2em",
      "1em",
    ],
  ])("warns when %s differs from the USWDS default it falls back to", (_, t, css, def) => {
    expect(buildSassOverrides([t], DEFAULTS).warnings).toEqual([
      `${t.sassVariable} (${t.path}): the fork's ${css} has no USWDS token, so the USWDS ` +
        `default ${def} applies. Set it by hand if the project needs the fork's value.`,
    ]);
  });

  it("warns about and skips a variable that isn't a USWDS setting", () => {
    const result = buildSassOverrides(
      [token("x.y", "component", "$theme-x-y", "color.primary")],
      DEFAULTS,
    );

    expect(result.overrides).toEqual([]);
    expect(result.warnings).toEqual([
      "$theme-x-y (x.y) isn't a setting in this USWDS release; skipped.",
    ]);
  });

  it("emits a setting once when two tokens port it, and warns when they disagree", () => {
    const again = token("color.brand", "theme", "$theme-color-primary", "color.blue.vivid.60");
    const result = buildSassOverrides([primary, again], DEFAULTS);

    expect(result.overrides.map((o) => o.token)).toEqual(["color.primary"]);
    expect(result.warnings).toEqual([
      '$theme-color-primary is set by both color.primary ("red-60v") and color.brand ("blue-60v"); kept color.primary.',
    ]);
  });

  it("emits a setting once, without a warning, when two tokens agree on it", () => {
    const same = { ...primary, path: "color.brand" };
    const result = buildSassOverrides([primary, same], DEFAULTS);

    expect(result.overrides).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  it("warns about and skips a token that sets one key of a map setting", () => {
    const entry = { ...primary, sassKey: "card" };
    const result = buildSassOverrides([entry], DEFAULTS);

    expect(result.overrides).toEqual([]);
    expect(result.warnings).toEqual([
      "$theme-color-primary (color.primary) sets only the map key card; skipped. Set that key in the map yourself.",
    ]);
  });

  it("ignores system tokens, which aren't $theme-* settings", () => {
    const gap = token("column-gap.05", "system", "$system-column-gaps", "spacing.05");

    expect(buildSassOverrides([gap], DEFAULTS)).toMatchObject({
      overrides: [],
      functions: [],
      warnings: [],
    });
  });

  it("gives theme tokens a call by their own name and other tokens a call by their target", () => {
    expect(buildSassOverrides([primary, radius], DEFAULTS).functions).toEqual([
      { token: "color.primary", setting: "$theme-color-primary", call: 'color("primary")' },
      {
        token: "button.border-radius",
        setting: "$theme-button-border-radius",
        call: 'radius("md")',
      },
    ]);
  });

  it("uses the family for size() and line-height() calls", () => {
    const fontSize = token("body.font-size", "theme", "$theme-body-font-size", "type-scale.sm");

    expect(buildSassOverrides([fontSize], DEFAULTS, "body").functions[0].call).toBe(
      'size("body", "sm")',
    );
  });
});
