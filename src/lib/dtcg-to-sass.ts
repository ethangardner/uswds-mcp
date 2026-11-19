import type { DtcgToken } from "../types.js";

/** Quotes a token name as a Sass string: `md` → `"md"`. */
const q = (s: string) => `"${s}"`;

/** A token as a Sass argument: numeric keys bare (`radius(0)` works, `radius("0")` doesn't). */
const arg = (k: string) => (/^\d+$/.test(k) ? k : q(k));

/** The key itself, for settings that take a bare number or keyword. */
const raw = (k: string) => k;

/** `05` → `0.5`, `205` → `2.5`; undefined for anything else. */
function halfStep(key: string): string | undefined {
  const half = /^(\d?)05$/.exec(key);
  return half ? `${half[1] || "0"}.5` : undefined;
}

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
 * DTCG color names that USWDS spells differently; the DTCG names fail to compile.
 * USWDS knows `$theme-color-base-ink` only as `"ink"`, and has no `gray-100` grade:
 * its `#000000` is `"black"`.
 */
const USWDS_COLOR_NAMES: Record<string, string> = { "base-ink": "ink", "gray-100": "black" };

/** `blue.vivid.60` → `blue-60v`; `blue.10` → `blue-10`; `base-ink` → `ink`. */
function colorToken(key: string): string {
  const name = key.replace(/^(.+)\.vivid\.(\d+)$/, "$1-$2v").replaceAll(".", "-");
  return USWDS_COLOR_NAMES[name] ?? name;
}

/**
 * The `units()` argument for a DTCG spacing key, written the way USWDS defaults write it:
 * half steps as numbers (`05` → `0.5`, which `units()` maps back to `"05"`), whole steps as
 * numbers, named sizes and negatives quoted. `em` keys have no USWDS spacing token.
 */
function spacingArg(key: string): string | undefined {
  if (key.endsWith("em")) return undefined;
  return halfStep(key) ?? arg(key);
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
    // The settings that use negative spacing (e.g. a sticky offset) take raw CSS, not a token.
    value: (k) => (k.startsWith("neg-") ? undefined : spacingArg(k)),
    call: (k) => {
      const v = spacingArg(k);
      return v === undefined ? null : `units(${v})`;
    },
  },
  breakpoint: { value: q, call: (k) => `units(${q(k)})` },
  "border-radius": { value: arg, call: (k) => `radius(${arg(k)})` },
  "font-role": { value: q, call: (k) => `family(${q(k)})` },
  "font-type": { value: q, call: (k) => `family(${q(k)})` },
  // family() takes a role or type, not a typeface name.
  "font-family": { value: q, call: () => null },
  // size() and line-height() need a family the token doesn't carry.
  "type-scale": { value: q, call: (k, f) => (f ? `size(${q(f)}, ${q(k)})` : null) },
  "line-height": { value: raw, call: (k, f) => (f ? `line-height(${q(f)}, ${k})` : null) },
  "font-weight": { value: raw, call: (k) => `font-weight(${arg(k)})` },
  // System type-scale steps; size() takes the theme scale names instead.
  "font-size": { value: raw, call: () => null },
  measure: {
    value: (k) => MEASURE[k],
    call: (k) => {
      const n = MEASURE[k];
      return n ? `measure(${n})` : null;
    },
  },
  "border-style": { value: raw, call: () => null },
};

/** Splits `color.blue.10` into its rule and the key `blue.10`; undefined for an unknown root. */
function ruleFor(path: string): { rule: Rule; key: string } | undefined {
  const [root, ...rest] = path.split(".");
  const rule = RULES[root];
  return rule ? { rule, key: rest.join(".") } : undefined;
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
  return found?.rule.value(found.key);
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
  return found ? found.rule.call(found.key, family) : null;
}

/**
 * Reduces a Sass value to a form where equivalent USWDS spellings compare equal: quotes
 * dropped, and `"05"`/`0.5` (which `units()` treats as one token) unified.
 */
function canonical(value: string): string {
  const bare = value.replace(/^["']|["']$/g, "");
  return halfStep(bare) ?? bare;
}

/** A resolved DTCG value as CSS: `{ value: 33, unit: "%" }` → `33%`, `3` → `3`. */
function cssText(value: unknown): string {
  if (typeof value === "object" && value !== null && "value" in value) {
    const { value: n, unit = "" } = value as { value: unknown; unit?: string };
    return `${String(n)}${unit}`;
  }
  return typeof value === "string" ? value : JSON.stringify(value);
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
 *   falls back to the USWDS default and is listed in `fallbacks` instead of `overrides`,
 *   with a warning when the fork's value differs from that default.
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
  const result: Omit<SassOverrides, "code"> = {
    overrides: [],
    functions: [],
    fallbacks: [],
    warnings: [],
  };
  const seen = new Map<string, { token: string; shown: string }>();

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
    if (t.sassKey) {
      result.warnings.push(
        `${setting} (${t.path}) sets only the map key ${t.sassKey}; skipped. ` +
          "Set that key in the map yourself.",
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
    const forkValue = t.aliasOf ? `{${t.aliasOf}}` : t.value;
    // Sass rejects a `with` block that configures one variable twice.
    const shown = value ?? JSON.stringify(forkValue);
    const first = seen.get(setting);
    if (first) {
      if (first.shown !== shown) {
        result.warnings.push(
          `${setting} is set by both ${first.token} (${first.shown}) and ${t.path} (${shown}); ` +
            `kept ${first.token}.`,
        );
      }
      continue;
    }
    seen.set(setting, { token: t.path, shown });

    if (value === undefined) {
      result.fallbacks.push({ token: t.path, setting, forkValue, default: def });
      // Some settings feed Sass functions (megamenu columns), so a CSS value can't stand in.
      const css = cssText(t.value);
      if (canonical(css) !== canonical(def)) {
        result.warnings.push(
          `${setting} (${t.path}): the fork's ${css} has no USWDS token, so the USWDS default ` +
            `${def} applies. Set it by hand if the project needs the fork's value.`,
        );
      }
      continue;
    }
    if (canonical(value) !== canonical(def)) {
      result.overrides.push({ token: t.path, setting, value, default: def });
    }
  }

  const code = result.overrides.length
    ? `@use "uswds" with (\n${result.overrides.map((o) => `  ${o.setting}: ${o.value}`).join(",\n")}\n);`
    : "// Every setting matches the USWDS default; no overrides needed.";
  return { code, ...result };
}
