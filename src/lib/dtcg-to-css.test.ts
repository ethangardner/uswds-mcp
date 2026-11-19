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

describe("buildCssDeclarations values", () => {
  it.each([
    ["a dimension", { value: { value: 0.25, unit: "rem" } }, "0.25rem"],
    ["a percentage", { value: { value: 33, unit: "%" } }, "33%"],
    ["a number", { value: 3 }, "3"],
    ["a keyword", { value: "dashed" }, "dashed"],
    [
      "an opaque color",
      { value: { colorSpace: "srgb", components: [0, 0.3686, 0.6353], hex: "#005ea2" } },
      "#005ea2",
    ],
    [
      "a translucent color",
      { value: { colorSpace: "srgb", components: [0, 0, 0], alpha: 0.1, hex: "#000000" } },
      "rgba(0,0,0,0.1)",
    ],
    [
      "a translucent color, rounding each channel",
      { value: { components: [0.1, 0.5, 1], alpha: 0.5, hex: "#1a80ff" } },
      "rgba(26,128,255,0.5)",
    ],
    [
      "a font stack, quoting names with spaces",
      { value: ["Source Sans Pro Web", "Helvetica Neue", "Helvetica", "sans-serif"] },
      "'Source Sans Pro Web', 'Helvetica Neue', Helvetica, sans-serif",
    ],
    [
      "a shadow",
      {
        value: {
          color: { components: [0, 0, 0], alpha: 0.1, hex: "#000000" },
          offsetX: { value: 0, unit: "px" },
          offsetY: { value: 1, unit: "px" },
          blur: { value: 0.25, unit: "rem" },
          spread: { value: 0, unit: "px" },
        },
      },
      "0px 1px 0.25rem 0px rgba(0,0,0,0.1)",
    ],
  ])("writes %s", (_, extra, expected) => {
    expect(valueOf(tok("x.y", "system", extra))).toBe(expected);
  });

  it("resolves a system token's alias to its value, as the fork's build does", () => {
    const target = tok("spacing.1", "system", { value: { value: 0.5, unit: "rem" } });
    const token = tok("border-width.1", "system", {
      aliasOf: "spacing.1",
      value: { value: 0.5, unit: "rem" },
    });

    expect(valueOf(token, [target])).toBe("0.5rem");
  });

  it("writes an alias as var() of the target's name, so overrides flow through the tiers", () => {
    const target = tok("border-radius.md", "theme");
    const token = tok("button.border-radius", "component", { aliasOf: "border-radius.md" });

    expect(valueOf(token, [target])).toBe("var(--usa-theme-border-radius-md)");
  });
});

describe("buildCssDeclarations", () => {
  const md = tok("border-radius.md", "theme", { aliasOf: "spacing.05" });
  const spacing = tok("spacing.05", "system", { value: { value: 0.25, unit: "rem" } });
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
