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

/**
 * Quotes one font family name the way Style Dictionary's fontFamily/css does: a name with
 * whitespace is wrapped in single quotes unless it's already quoted, and apostrophes in an
 * unquoted name are escaped.
 */
function fontName(raw: string): string {
  const name = raw.trim();
  if (/^(['"]).*\1$/.test(name)) return name;
  const escaped = name.replace(/'/g, "\\'");
  return /\s/.test(escaped) ? `'${escaped}'` : escaped;
}

/** A font stack from an array or a comma-separated string. */
const fontStack = (value: unknown) =>
  (Array.isArray(value) ? value : String(value).split(",")).map(String).map(fontName).join(", ");

/** `{ value: 0.25, unit: "rem" }` → `0.25rem`. */
const dimension = (v: { value: number; unit?: string }) => `${v.value}${v.unit ?? ""}`;

/**
 * A DTCG color as its hex, or `rgba()` from the hex when alpha is below 1. The hex is the
 * sRGB form in every color space, so it's used instead of `components`.
 */
function color(path: string, v: { hex?: string; alpha?: number }): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v.hex ?? "");
  if (!hex) throw new Error(`${path}: color has no hex`);
  const alpha = v.alpha ?? 1;
  if (alpha >= 1) return v.hex!;
  const [r, g, b] = hex.slice(1).map((h) => parseInt(h, 16));
  return `rgba(${r},${g},${b},${alpha})`;
}

interface Shadow {
  color: { hex?: string; alpha?: number };
  offsetX: { value: number; unit?: string };
  offsetY: { value: number; unit?: string };
  blur: { value: number; unit?: string };
  spread: { value: number; unit?: string };
  inset?: boolean;
}

/** One shadow, or a layered list, as Style Dictionary's shadow/css/shorthand writes it. */
function shadow(path: string, value: Shadow | Shadow[]): string {
  const one = (s: Shadow) =>
    `${s.inset ? "inset " : ""}${[s.offsetX, s.offsetY, s.blur, s.spread].map(dimension).join(" ")} ${color(path, s.color)}`;
  return Array.isArray(value) ? value.map(one).join(", ") : one(value);
}

/**
 * Writes a token's resolved value as CSS, choosing the format by its `$type`, like the fork's
 * `getTokenValueWithUnit` plus the fontFamily/css and shadow/css/shorthand transforms its
 * build applies.
 *
 * @throws For a null value (which would silently break every `var()` using it, as the fork's
 *   build also refuses), a color without a hex, or a composite type this can't write, so a
 *   broken declaration is never returned.
 */
function literal({ path, type, value }: DtcgToken): string {
  if (value === null || value === undefined) throw new Error(`${path}: $value is null`);
  switch (type) {
    case "fontFamily":
      return fontStack(value);
    case "shadow":
      return shadow(path, value as Shadow | Shadow[]);
    case "color":
      return color(path, value as { hex?: string });
    case "dimension":
      return dimension(value as { value: number; unit?: string });
  }
  if (typeof value === "string" || typeof value === "number") return String(value);
  throw new Error(`${path}: can't write a ${type ?? "untyped"} value as CSS`);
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
  const refs: string[] = [];
  const declarations = selected.map((t) => {
    // The fork's build keeps references only above the system tier (outputReferences).
    const target = t.aliasOf && t.tier !== "system" ? all.get(t.aliasOf) : undefined;
    if (target) refs.push(cssName(target));
    const value = target ? `var(${cssName(target)})` : literal(t);
    return { token: t.path, name: cssName(t), value };
  });

  const declared = new Set(declarations.map((d) => d.name));
  const requires = [...new Set(refs)].filter((name) => !declared.has(name));

  const code = `:root {\n${declarations.map((d) => `  ${d.name}: ${d.value};`).join("\n")}\n}`;
  return { code, declarations, requires };
}
