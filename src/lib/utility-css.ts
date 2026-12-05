import postcss, { type AtRule, type Rule } from "postcss";
import type { UtilityClass } from "../types.js";

/**
 * The packages the class table is compiled from: the utilities, and the layout grid, whose
 * `grid-*` classes the layout grid utility page documents.
 */
export const UTILITY_PACKAGES = ["uswds-utilities", "usa-layout-grid"] as const;

/** A selector's leading compound, e.g. `.grid-row.grid-gap-2` in `.grid-row.grid-gap-2>*`. */
const LEADING_COMPOUND = /^[^\s>+~]*/;
const CLASS = /\.((?:[\w-]|\\.)+)/g;
/** A pseudo-class's argument, e.g. `(.y,.z)` in `.x:not(.y,.z)`; USWDS never nests them. */
const PSEUDO_ARGUMENT = /\([^()]*\)/g;
/** The substring a `[class*=font-mono-]` selector matches. */
const CLASS_SUBSTRING = /\[class\*=["']?([^"'\]]+)["']?\]/;

/**
 * The class a selector styles, split into its prefix and its unprefixed name: `tablet:` and
 * `grid-gap-2` for `.grid-row.tablet\:grid-gap-2`. It's the leading compound's last class, since
 * USWDS qualifies some classes with a parent class, as it does `grid-gap-2` with `grid-row`.
 * Classes inside a pseudo-class's argument, like `y` in `.x:not(.y)`, don't count.
 */
function classOf(selector: string): { variant: string; base: string } | undefined {
  const compound = selector.replace(PSEUDO_ARGUMENT, "").match(LEADING_COMPOUND)![0];
  const escaped = [...compound.matchAll(CLASS)].at(-1)?.[1];
  if (!escaped) return undefined;
  const name = escaped.replace(/\\(.)/g, "$1");
  const split = name.lastIndexOf(":") + 1;
  return { variant: name.slice(0, split), base: name.slice(split) };
}

/** A rule's declarations as `margin-left: auto; margin-right: auto`. */
function formatDeclarations(rule: Rule): string {
  return rule.nodes
    .filter((node) => node.type === "decl")
    .map(({ prop, value, important }) => `${prop}: ${value}${important ? " !important" : ""}`)
    .join("; ");
}

/** A rule's enclosing conditions, outermost first. */
function enclosingAtRules(rule: Rule): string[] {
  const atRules: string[] = [];
  for (let parent = rule.parent; parent; parent = parent.parent as Rule["parent"]) {
    if (parent.type !== "atrule") continue;
    const { name, params } = parent as AtRule;
    atRules.unshift(`@${name}${params ? ` ${params}` : ""}`);
  }
  return atRules;
}

/**
 * Read compiled USWDS utility CSS into one entry per class.
 *
 * A selector's class is the last class of its leading compound, so `.grid-row.grid-gap-2>*` is a
 * `grid-gap-2` rule. A prefixed class such as `tablet:hover:border-1px` becomes the
 * `tablet:hover:` variant of `border-1px`, not an entry of its own. A `[class*=font-mono-]` rule
 * applies to every class whose name contains `font-mono-`. Each class keeps every rule that
 * applies to it unprefixed, in source order, with its full enclosing at-rule ancestry.
 *
 * @param css - Sass output in `compressed` style, which has no comments.
 * @returns The classes in the order the CSS defines them.
 */
export function extractUtilityClasses(css: string): UtilityClass[] {
  const root = postcss.parse(css);
  const classes = new Map<string, UtilityClass & { variants: string[] }>();

  root.walkRules(({ selectors }) => {
    for (const selector of selectors) {
      const named = classOf(selector);
      if (!named) continue;
      const entry = classes.get(named.base) ?? { class: named.base, rules: [], variants: [] };
      classes.set(named.base, entry);
      if (named.variant && !entry.variants.includes(named.variant))
        entry.variants.push(named.variant);
    }
  });

  // A second pass, so an attribute rule reaches classes the CSS defines after it.
  root.walkRules((rule) => {
    const atRules = enclosingAtRules(rule);
    const applied = { css: formatDeclarations(rule), ...(atRules.length ? { atRules } : {}) };
    for (const selector of rule.selectors) {
      const named = classOf(selector);
      if (named?.variant) continue;
      if (named) {
        classes.get(named.base)!.rules.push({ selector, ...applied });
        continue;
      }
      const substring = selector.match(CLASS_SUBSTRING)?.[1];
      if (!substring) continue;
      for (const entry of classes.values())
        if (entry.class.includes(substring)) entry.rules.push({ selector, ...applied });
    }
  });

  return [...classes.values()].map(({ variants, ...entry }) => ({
    ...entry,
    ...(variants.length ? { variants } : {}),
  }));
}
