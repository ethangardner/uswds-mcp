import { existsSync } from "node:fs";
import path from "node:path";

interface ConditionalJs {
  /** A literal substring of the package's `src/index.js` that its JS selects on. */
  hook: string;
  /** Whether rendered markup carries the hook, so the package's JS acts on it. */
  matches: (markup: string) => boolean;
  /** Plain-language condition under which the JS is needed. */
  when: string;
}

/**
 * Packages that ship JS acting only on markup with a specific hook. Every other package that
 * ships `src/index.js` needs its JS for every use. Each `hook` is checked against the pinned
 * USWDS source, so a release that renames one fails a test instead of drifting.
 */
export const CONDITIONAL_JS: Record<string, ConditionalJs> = {
  "usa-button": {
    hook: 'a[class*="usa-button"]',
    matches: (markup) => /<a\b[^>]*\bclass="[^"]*usa-button/.test(markup),
    when: 'the button is a link (`<a class="usa-button">`): the JS makes Space activate it, and a native `<button>` needs none',
  },
  "usa-footer": {
    hook: "-footer--big",
    matches: (markup) => /usa-footer--big\b/.test(markup),
    when: "the footer is `usa-footer--big` (collapsible navigation on mobile)",
  },
  "usa-language-selector": {
    hook: "-language__submenu",
    matches: (markup) => /usa-language__submenu/.test(markup),
    when: "the selector has a dropdown (`usa-language__submenu`), as with three or more languages",
  },
  "usa-search": {
    hook: ".js-search-button",
    matches: (markup) => /js-search-button/.test(markup),
    when: "the search button carries the `js-search-button` class (no USWDS markup does)",
  },
  "usa-table": {
    hook: "th[data-sortable]",
    matches: (markup) => /\bdata-sortable\b/.test(markup),
    when: "the table is sortable (`th[data-sortable]`)",
  },
};

/**
 * Classify how much a package depends on its JavaScript.
 *
 * @param sourceRoot - Directory containing `packages/`.
 * @param pkg - Package name, e.g. `usa-table`.
 * @returns `none` when the package ships no `src/index.js`; `conditional` when its JS acts only
 *   on markup with a hook (see {@link CONDITIONAL_JS}); otherwise `always`.
 */
export function jsRequirement(sourceRoot: string, pkg: string): "always" | "conditional" | "none" {
  if (!pkg || !existsSync(path.join(sourceRoot, "packages", pkg, "src/index.js"))) return "none";
  return pkg in CONDITIONAL_JS ? "conditional" : "always";
}

/**
 * Whether rendered markup carries a hook that any conditional package's JS acts on. Checks every
 * package, not only the component's own: USWDS's JS runs page-wide, so a link-button inside a
 * card needs the same JS as one in a `usa-button` example.
 *
 * @param markup - Rendered component markup.
 * @returns `true` when at least one {@link CONDITIONAL_JS} hook is present.
 */
export function markupRequiresJs(markup: string): boolean {
  return Object.values(CONDITIONAL_JS).some(({ matches }) => matches(markup));
}
