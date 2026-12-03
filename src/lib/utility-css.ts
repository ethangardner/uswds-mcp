import type { UtilityClass } from "../types.js";

/**
 * The packages the class table is compiled from: the utilities, and the layout grid, whose
 * `grid-*` classes the layout grid utility page documents.
 */
export const UTILITY_PACKAGES = ["uswds-utilities", "usa-layout-grid"] as const;

/** An at-rule's opening (`@media`, `@supports`), its closing brace, or a rule and its declarations. */
const CSS_TOKEN = /(@[^{]*\{)|\}|([^{}]+)\{([^{}]*)\}/g;
const FIRST_CLASS = /\.((?:[\w-]|\\.)+)/;

/** `margin-left:auto;margin-right:auto` as `margin-left: auto; margin-right: auto`. */
function formatDeclarations(block: string): string {
  return block
    .split(";")
    .filter(Boolean)
    .map((declaration) => declaration.replace(":", ": "))
    .join("; ");
}

/**
 * Read compiled, compressed USWDS utility CSS into one entry per class.
 *
 * A rule's class is the first class in each selector of its list. A prefixed class such as
 * `tablet:hover:border-1px` becomes the `tablet:hover:` variant of `border-1px`, not an entry of
 * its own. A class's `css` is its own rule's declarations, outside any `@media` or
 * `@supports` block. A class with no rule of its own, like `add-aspect-4x3`, takes the first rule
 * that styles it.
 *
 * @param css - Sass output in `compressed` style, which has no comments.
 * @returns The classes in the order the CSS defines them.
 */
export function extractUtilityClasses(css: string): UtilityClass[] {
  const classes = new Map<string, { own?: string; first: string; variants: string[] }>();
  let inAtRule = false;

  for (const [token, atRuleOpen, selectors, block] of css.matchAll(CSS_TOKEN)) {
    if (atRuleOpen) inAtRule = true;
    if (token === "}") inAtRule = false;
    if (!selectors) continue;

    for (const selector of selectors.split(",")) {
      const escaped = selector.match(FIRST_CLASS)?.[1];
      if (!escaped) continue;
      const name = escaped.replace(/\\(.)/g, "$1");
      const split = name.lastIndexOf(":") + 1;
      const [variant, base] = [name.slice(0, split), name.slice(split)];

      const entry = classes.get(base) ?? { first: formatDeclarations(block), variants: [] };
      classes.set(base, entry);
      if (variant && !entry.variants.includes(variant)) entry.variants.push(variant);
      if (!variant && !inAtRule && selector === `.${escaped}`)
        entry.own = formatDeclarations(block);
    }
  }

  return [...classes].map(([name, { own, first, variants }]) => ({
    class: name,
    css: own ?? first,
    ...(variants.length ? { variants } : {}),
  }));
}
