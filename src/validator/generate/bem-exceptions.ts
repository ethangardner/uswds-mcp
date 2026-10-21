import { HtmlValidate, StaticConfigLoader } from "html-validate";
import { BemStructure, type BemContext, type BemException } from "../plugin/rules/bem-structure.js";

/**
 * Classes that USWDS's own reference renders use against BEM structure, each with the parent
 * blocks it appears under and the golden files that show it. `uswds/bem-structure` allows these, so the allowlist is data, never
 * opinion. It runs the rule itself (exceptions off, fragment mode) over every golden render, so
 * the allowlist and the rule can't disagree about what counts as a violation. Root-level
 * fragment warnings aren't exceptions; only errors are. Scoping by parent block keeps a class
 * flagged elsewhere (`usa-nav__link` inside `usa-prose`) reportable.
 *
 * @param files - Golden renders keyed `<id>.html`.
 * @param all - The ref's `usa-*` class vocabulary.
 * @returns `{ [class]: { parents, sources } }`, with sorted keys, parents and ids.
 */
export async function computeBemExceptions(
  files: Map<string, string>,
  all: string[],
): Promise<Record<string, BemException>> {
  const hv = new HtmlValidate(
    new StaticConfigLoader({
      plugins: [{ name: "uswds-bem", rules: { "uswds/bem-structure": BemStructure } }],
      rules: {
        "uswds/bem-structure": ["error", { fragment: true, classes: { all, bemExceptions: {} } }],
      },
    }),
  );
  const found = new Map<string, { parents: Set<string>; sources: Set<string> }>();
  for (const [file, html] of files) {
    const report = await hv.validateString(html, file);
    for (const m of report.results[0]?.messages ?? []) {
      if (m.ruleId !== "uswds/bem-structure") continue;
      const context = m.context as BemContext;
      if (context.severity === "warning") continue;
      const entry = found.get(context.cls) ?? { parents: new Set(), sources: new Set() };
      context.parents.forEach((p) => entry.parents.add(p));
      entry.sources.add(file.replace(/\.html$/, ""));
      found.set(context.cls, entry);
    }
  }
  return Object.fromEntries(
    [...found.keys()].sort().map((cls) => {
      const { parents, sources } = found.get(cls)!;
      return [cls, { parents: [...parents].sort(), sources: [...sources].sort() }];
    }),
  );
}
