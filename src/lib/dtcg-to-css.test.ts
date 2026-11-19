import { describe, it, expect } from "vitest";
import { buildCssDeclarations, cssName } from "./dtcg-to-css.js";
import type { DtcgToken } from "../types.js";

/** A token with only what a test needs; `value` defaults to a placeholder. */
const tok = (path: string, tier: string, extra: Partial<DtcgToken> = {}): DtcgToken => ({
  path,
  tier,
  value: 0,
  ...extra,
});

describe("cssName: mirrors generateTokenName in uswds-elements packages/tokens", () => {
  it.each([
    ["column-gap.2", "system", "--usa-column-gap-2"],
    ["column-gap.sm", "theme", "--usa-theme-column-gap-sm"],
    ["color.error", "state", "--usa-theme-color-error"],
    ["alert.bar-width", "component", "--usa-theme-alert-bar-width"],
    ["font-family.system", "system", "--usa-font-family-system"],
    ["color.blue-cool.vivid.5", "system", "--usa-color-blue-cool-vivid-5"],
    ["legacy.gap", undefined, "--usa-legacy-gap"],
  ])("%s (%s) → %s", (path, tier, expected) => {
    expect(cssName({ path, tier })).toBe(expected);
  });
});

/** Declares `token` alone and returns its CSS value. */
const valueOf = (token: DtcgToken, others: DtcgToken[] = []) => {
  const all = new Map([token, ...others].map((t) => [t.path, t]));
  return buildCssDeclarations([token], all).declarations[0].value;
};

const black = (alpha?: number) => ({
  colorSpace: "srgb",
  components: [0, 0, 0],
  alpha,
  hex: "#000000",
});
const px = (value: number) => ({ value, unit: "px" });

describe("buildCssDeclarations values", () => {
  it.each([
    ["a dimension", "dimension", { value: 0.25, unit: "rem" }, "0.25rem"],
    ["a percentage", "dimension", { value: 33, unit: "%" }, "33%"],
    ["a number", "number", 3, "3"],
    ["a keyword", "strokeStyle", "dashed", "dashed"],
    ["an opaque color", "color", { components: [0, 0.3686, 0.6353], hex: "#005ea2" }, "#005ea2"],
    ["a translucent color", "color", black(0.1), "rgba(0,0,0,0.1)"],
    [
      "a translucent color from its hex, whatever the color space",
      "color",
      { colorSpace: "display-p3", components: [0.9, 0.1, 0.1], alpha: 0.5, hex: "#1a80ff" },
      "rgba(26,128,255,0.5)",
    ],
    [
      "a font stack, quoting names with whitespace",
      "fontFamily",
      ["Source Sans Pro Web", "Helvetica\tNeue", "Helvetica", "sans-serif"],
      "'Source Sans Pro Web', 'Helvetica\tNeue', Helvetica, sans-serif",
    ],
    [
      "a font name that is already quoted",
      "fontFamily",
      ['"Source Sans Pro"'],
      '"Source Sans Pro"',
    ],
    ["a font name with an apostrophe", "fontFamily", ["O'Neil Sans"], "'O\\'Neil Sans'"],
    [
      "a font stack written as one string",
      "fontFamily",
      "Public Sans, Arial",
      "'Public Sans', Arial",
    ],
    [
      "a shadow",
      "shadow",
      {
        color: black(0.1),
        offsetX: px(0),
        offsetY: px(1),
        blur: { value: 0.25, unit: "rem" },
        spread: px(0),
      },
      "0px 1px 0.25rem 0px rgba(0,0,0,0.1)",
    ],
    [
      "inset and layered shadows",
      "shadow",
      [
        { color: black(), offsetX: px(0), offsetY: px(1), blur: px(2), spread: px(0), inset: true },
        { color: black(0.5), offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0) },
      ],
      "inset 0px 1px 2px 0px #000000, 0px 2px 4px 0px rgba(0,0,0,0.5)",
    ],
  ])("writes %s", (_, type, value, expected) => {
    expect(valueOf(tok("x.y", "system", { type, value }))).toBe(expected);
  });

  it.each([
    ["a null value", "dimension", null, "x.y: $value is null"],
    [
      "a type it can't write",
      "cubicBezier",
      [0.4, 0, 0.2, 1],
      "x.y: can't write a cubicBezier value",
    ],
    [
      "a composite of another type",
      "typography",
      { fontSize: px(16) },
      "x.y: can't write a typography value",
    ],
    ["a color without a hex", "color", { components: [0, 0, 0] }, "x.y: color has no hex"],
  ])("rejects %s instead of writing broken CSS", (_, type, value, message) => {
    expect(() => valueOf(tok("x.y", "system", { type, value }))).toThrow(message);
  });

  it("resolves a system token's alias to its value, as the fork's build does", () => {
    const value = { value: 0.5, unit: "rem" };
    const target = tok("spacing.1", "system", { type: "dimension", value });
    const token = tok("border-width.1", "system", {
      type: "dimension",
      aliasOf: "spacing.1",
      value,
    });

    expect(valueOf(token, [target])).toBe("0.5rem");
  });

  it.each([["component"], [undefined]])(
    "keeps a %s token's alias as var() of the target's name, as the build does above system",
    (tier) => {
      const target = tok("border-radius.md", "theme");
      const token = tok("button.border-radius", tier as string, { aliasOf: "border-radius.md" });

      expect(valueOf(token, [target])).toBe("var(--usa-theme-border-radius-md)");
    },
  );
});

describe("buildCssDeclarations", () => {
  const md = tok("border-radius.md", "theme", { aliasOf: "spacing.05" });
  const spacing = tok("spacing.05", "system", {
    type: "dimension",
    value: { value: 0.25, unit: "rem" },
  });
  const button = tok("button.border-radius", "component", { aliasOf: "border-radius.md" });
  const all = new Map([md, spacing, button].map((t) => [t.path, t]));

  it("writes a :root block of the selected tokens", () => {
    expect(buildCssDeclarations([button, md], all).code).toBe(
      ":root {\n" +
        "  --usa-theme-button-border-radius: var(--usa-theme-border-radius-md);\n" +
        "  --usa-theme-border-radius-md: var(--usa-spacing-05);\n" +
        "}",
    );
  });

  it("lists each property the block references but doesn't declare, once", () => {
    const card = tok("card.border-radius", "component", { aliasOf: "border-radius.md" });

    expect(buildCssDeclarations([button, md], all).requires).toEqual(["--usa-spacing-05"]);
    expect(buildCssDeclarations([button, card], all).requires).toEqual([
      "--usa-theme-border-radius-md",
    ]);
  });

  it("names each declaration's token", () => {
    expect(buildCssDeclarations([spacing], all).declarations).toEqual([
      { token: "spacing.05", name: "--usa-spacing-05", value: "0.25rem" },
    ]);
  });
});
