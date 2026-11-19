import type { DtcgToken } from "../types.js";

const q = (s: string) => `"${s}"`;

/** USWDS measure tokens are numbered 1–6 (`_properties.scss`); the DTCG tokens name them. */
const MEASURE: Record<string, string> = {
  smaller: "1",
  small: "2",
  base: "3",
  large: "4",
  larger: "5",
  largest: "6",
  none: q("none"),
};

/**
 * DTCG color names that USWDS spells differently. USWDS's `color()` and color settings know
 * `$theme-color-base-ink` only as `"ink"`; `color("base-ink")` fails to compile.
 */
const USWDS_COLOR_NAMES: Record<string, string> = { "base-ink": "ink" };

/** `blue.vivid.60` → `blue-60v`; `blue.10` → `blue-10`; `base-ink` → `ink`. */
function colorToken(key: string): string {
  const name = key.replace(/^(.+)\.vivid\.(\d+)$/, "$1-$2v").replaceAll(".", "-");
  return USWDS_COLOR_NAMES[name] ?? name;
}

/**
 * The USWDS spacing token for a DTCG spacing key, written the way USWDS defaults write it:
 * half steps as numbers (`05` → `0.5`, which `units()` maps back to `"05"`), whole steps as
 * numbers, named sizes quoted. `em` and negative keys have no USWDS spacing token; the
 * settings that use them take raw CSS.
 */
function spacingValue(key: string): string | undefined {
  if (/em$|^neg-/.test(key)) return undefined;
  const half = /^(\d?)05$/.exec(key);
  if (half) return `${half[1] || "0"}.5`;
  if (/^\d+$/.test(key)) return key;
  return q(key);
}

interface Rule {
  /** The value a `$theme-*` setting takes for this token, or undefined if USWDS has none. */
  value: (key: string) => string | undefined;
  /** The USWDS function call for custom styles, or null when there isn't one. */
  call: (key: string, family?: string) => string | null;
}

/** One rule per DTCG alias root. Function signatures are from uswds-core v3.14.0. */
const RULES: Record<string, Rule> = {
  color: { value: (k) => q(colorToken(k)), call: (k) => `color(${q(colorToken(k))})` },
  spacing: {
    value: spacingValue,
    call: (k) => {
      const v = spacingValue(k);
      return v === undefined ? null : `units(${v})`;
    },
  },
  breakpoint: { value: q, call: (k) => `units(${q(k)})` },
  "border-radius": { value: q, call: (k) => `radius(${q(k)})` },
  "font-role": { value: q, call: (k) => `family(${q(k)})` },
  "font-type": { value: q, call: (k) => `family(${q(k)})` },
  // family() takes a role or type, not a typeface name.
  "font-family": { value: q, call: () => null },
  // size() and line-height() need a family the token doesn't carry.
  "type-scale": { value: q, call: (k, f) => (f ? `size(${q(f)}, ${q(k)})` : null) },
  "line-height": { value: (k) => k, call: (k, f) => (f ? `line-height(${q(f)}, ${k})` : null) },
  "font-weight": {
    value: (k) => k,
    call: (k) => `font-weight(${/^\d+$/.test(k) ? k : q(k)})`,
  },
  // System type-scale steps; size() takes the theme scale names instead.
  "font-size": { value: (k) => k, call: () => null },
  measure: {
    value: (k) => MEASURE[k],
    call: (k) => (MEASURE[k] ? `measure(${MEASURE[k]})` : null),
  },
  "border-style": { value: (k) => k, call: () => null },
};

/** Splits `color.blue.10` into its rule and the key `blue.10`; undefined for an unknown root. */
function ruleFor(path: string): [Rule, string] | undefined {
  const [root, ...rest] = path.split(".");
  const rule = RULES[root];
  return rule ? [rule, rest.join(".")] : undefined;
}

/**
 * The value a USWDS `$theme-*` setting takes for a DTCG token.
 *
 * @param path - The referenced token's dot path, e.g. `color.blue.vivid.60`.
 * @returns The Sass value (`"blue-60v"`, `0.5`, `"md"`), or undefined when USWDS has no
 *   token for it.
 */
export function sassValue(path: string): string | undefined {
  const found = ruleFor(path);
  return found ? found[0].value(found[1]) : undefined;
}

/**
 * The USWDS function call that produces a token's value in custom Sass.
 *
 * @param path - A token's dot path, e.g. `color.primary` or `spacing.2`.
 * @param family - A font role or type for `size()` and `line-height()`, e.g. `"body"`.
 * @returns The call, or null when there is no function for it (or it needs a family that
 *   wasn't given).
 */
export function sassCall(path: string, family?: string): string | null {
  const found = ruleFor(path);
  return found ? found[0].call(found[1], family) : null;
}

/**
 * Reduces a Sass value to a form where equivalent USWDS spellings compare equal: quotes
 * dropped, and `"05"`/`0.5` (which `units()` treats as one token) unified.
 */
function canonical(value: string): string {
  const bare = value.replace(/^["']|["']$/g, "");
  const half = /^(\d?)05$/.exec(bare);
  if (half) return `${half[1] || "0"}.5`;
  return bare;
}

export interface SassOverrides {
  code: string;
  overrides: Array<{ token: string; setting: string; value: string; default: string }>;
  functions: Array<{ token: string; setting: string; call: string | null }>;
  fallbacks: Array<{ token: string; setting: string; forkValue: unknown; default: string }>;
  warnings: string[];
}

/**
 * Translates DTCG theme, state and component tokens into official USWDS Sass.
 *
 * - The setting name always comes from `sassVariable`, never the token path.
 * - A token whose value has no USWDS token (a literal, or an alias like `spacing.1em`)
 *   falls back to the USWDS default and is listed in `fallbacks` instead of `overrides`.
 * - Only settings that differ from the default are emitted.
 * - A token whose own path is a USWDS token family (theme and state tokens such as
 *   `color.primary`) gets a call by its own name, `color("primary")`, so custom styles follow
 *   later overrides. Other tokens (`button.border-radius`) get a call by the token they
 *   reference.
 *
 * @param tokens - DTCG tokens; system-tier tokens are ignored.
 * @param defaults - USWDS setting defaults keyed by variable, as written in the source.
 * @param family - Optional font role or type for `size()` and `line-height()` calls.
 */
export function buildSassOverrides(
  tokens: DtcgToken[],
  defaults: Map<string, string>,
  family?: string,
): SassOverrides {
  const result: SassOverrides = {
    code: "",
    overrides: [],
    functions: [],
    fallbacks: [],
    warnings: [],
  };

  for (const t of tokens) {
    if (t.tier === "system" || !t.sassVariable) continue;
    const setting = t.sassVariable;
    const def = defaults.get(setting);
    if (def === undefined) {
      result.warnings.push(
        `${setting} (${t.path}) isn't a setting in this USWDS release; skipped.`,
      );
      continue;
    }

    const callPath = ruleFor(t.path) ? t.path : t.aliasOf;
    result.functions.push({
      token: t.path,
      setting,
      call: callPath ? sassCall(callPath, family) : null,
    });

    const value = t.aliasOf ? sassValue(t.aliasOf) : undefined;
    if (value === undefined) {
      const forkValue = t.aliasOf ? `{${t.aliasOf}}` : t.value;
      result.fallbacks.push({ token: t.path, setting, forkValue, default: def });
      continue;
    }
    if (canonical(value) !== canonical(def)) {
      result.overrides.push({ token: t.path, setting, value, default: def });
    }
  }

  result.code = result.overrides.length
    ? `@use "uswds" with (\n${result.overrides.map((o) => `  ${o.setting}: ${o.value}`).join(",\n")}\n);`
    : "// Every setting matches the USWDS default; no overrides needed.";
  return result;
}
