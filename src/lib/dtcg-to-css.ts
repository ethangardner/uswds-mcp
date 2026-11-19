import type { DtcgToken } from "../types.js";

/** Tiers whose tokens port a USWDS `$theme-*` setting and get a `theme-` segment. */
const THEME_TIERS = new Set(["theme", "state", "component"]);

/**
 * A token's CSS custom property name. Mirrors `generateTokenName` in uswds-elements
 * `packages/tokens/internals/token-helpers`: `--usa-`, then `theme-` for the theme, state and
 * component tiers, then the path joined with `-`.
 *
 * @param token - Its `path` and `tier`.
 * @returns The name with its leading `--`, e.g. `--usa-theme-alert-bar-width`.
 */
export function cssName({ path, tier }: Pick<DtcgToken, "path" | "tier">): string {
  const theme = tier && THEME_TIERS.has(tier) ? "theme-" : "";
  return `--usa-${theme}${path.replaceAll(".", "-")}`;
}

/** Quotes a font family name that contains a space, as Style Dictionary's fontFamily/css does. */
const fontName = (name: string) => (name.includes(" ") ? `'${name}'` : name);

/**
 * Writes a resolved DTCG value as CSS, like the fork's `getTokenValueWithUnit` plus the
 * fontFamily and shadow transforms its build applies.
 *
 * - Dimension → `0.25rem`; color → its hex, or `rgba()` when alpha is below 1.
 * - Font stack → names joined with `, `, quoted when they contain a space.
 * - Shadow → `offsetX offsetY blur spread color`.
 */
function literal(value: unknown): string {
  if (Array.isArray(value))
    return value.map((v) => (typeof v === "string" ? fontName(v) : literal(v))).join(", ");
  if (typeof value !== "object" || value === null) return String(value);

  const v = value as Record<string, unknown>;
  if ("unit" in v) return `${String(v.value)}${String(v.unit ?? "")}`;
  if ("hex" in v) {
    const alpha = (v.alpha as number | undefined) ?? 1;
    if (alpha >= 1) return String(v.hex);
    const [r, g, b] = (v.components as number[]).map((c) => Math.round(c * 255));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if ("offsetX" in v) {
    return [v.offsetX, v.offsetY, v.blur, v.spread, v.color].map(literal).join(" ");
  }
  return JSON.stringify(value);
}

export interface CssDeclarations {
  code: string;
  declarations: Array<{ token: string; name: string; value: string }>;
  /** Custom properties the block references with `var()` but doesn't declare. */
  requires: string[];
}

/**
 * Writes DTCG tokens as `--usa-*` custom properties, the way the fork's build writes them.
 * A theme, state or component alias stays a `var()` reference to its target, so overriding a
 * lower-tier token flows through to everything that references it (uswds-elements ADR-0010
 * Decision 2); system tokens are written as resolved values.
 *
 * @param selected - The tokens to declare.
 * @param all - Every token, to name alias targets.
 * @returns The `:root` block, one entry per declaration, and the referenced properties the
 *   block doesn't declare (they come from `@uswds/tokens` CSS or must be added).
 */
export function buildCssDeclarations(
  selected: DtcgToken[],
  all: Map<string, DtcgToken>,
): CssDeclarations {
  const declarations = selected.map((t) => {
    // The fork's build keeps references only above the system tier (outputReferences).
    const target = t.aliasOf && t.tier !== "system" ? all.get(t.aliasOf) : undefined;
    const value = target ? `var(${cssName(target)})` : literal(t.value);
    return { token: t.path, name: cssName(t), value };
  });

  const declared = new Set(declarations.map((d) => d.name));
  const referenced = declarations.flatMap((d) =>
    [...d.value.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]),
  );
  const requires = [...new Set(referenced)].filter((name) => !declared.has(name));

  const code = `:root {\n${declarations.map((d) => `  ${d.name}: ${d.value};`).join("\n")}\n}`;
  return { code, declarations, requires };
}
