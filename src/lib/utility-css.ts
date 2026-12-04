import postcss, { type AtRule, type Rule } from "postcss";
import type { UtilityClass } from "../types.js";

/**
 * The packages the class table is compiled from: the utilities, and the layout grid, whose
 * `grid-*` classes the layout grid utility page documents.
 */
export const UTILITY_PACKAGES = ["uswds-utilities", "usa-layout-grid"] as const;

const FIRST_CLASS = /\.((?:[\w-]|\\.)+)/;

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
 * A rule's class is the first class in each selector of its list. A prefixed class such as
 * `tablet:hover:border-1px` becomes the `tablet:hover:` variant of `border-1px`, not an entry of
 * its own. Every selector for the unprefixed class is retained with its declarations and full
 * enclosing at-rule ancestry.
 *
 * @param css - Sass output in `compressed` style, which has no comments.
 * @returns The classes in the order the CSS defines them.
 */
export function extractUtilityClasses(css: string): UtilityClass[] {
  const classes = new Map<string, UtilityClass>();

  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      const escaped = selector.match(FIRST_CLASS)?.[1];
      if (!escaped) continue;
      const name = escaped.replace(/\\(.)/g, "$1");
      const split = name.lastIndexOf(":") + 1;
      const [variant, base] = [name.slice(0, split), name.slice(split)];

      const entry = classes.get(base) ?? { class: base, rules: [], variants: [] };
      classes.set(base, entry);
      if (variant) {
        if (!entry.variants!.includes(variant)) entry.variants!.push(variant);
        continue;
      }

      const atRules = enclosingAtRules(rule);
      entry.rules.push({
        selector,
        css: formatDeclarations(rule),
        ...(atRules.length ? { atRules } : {}),
      });
    }
  });

  return [...classes.values()].map(({ variants, ...entry }) => ({
    ...entry,
    ...(variants?.length ? { variants } : {}),
  }));
}
