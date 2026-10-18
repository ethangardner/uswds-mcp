import { HtmlValidate, StaticConfigLoader } from "html-validate";
import { BemStructure, type BemContext } from "../plugin/rules/bem-structure.js";

/**
 * Classes that USWDS's own reference renders use against BEM structure, each with the golden
 * files that show it. `uswds/bem-structure` allows these, so the allowlist is data, never
 * opinion. It runs the rule itself (exceptions off, fragment mode) over every golden render, so
 * the allowlist and the rule can't disagree about what counts as a violation. Root-level
 * fragment warnings aren't exceptions; only errors are.
 *
 * @param files - Golden renders keyed `<id>.html`.
 * @param all - The ref's `usa-*` class vocabulary.
 * @returns `{ [class]: [golden id, …] }`, with sorted keys and ids.
 */
export async function computeBemExceptions(
  files: Map<string, string>,
  all: string[],
): Promise<Record<string, string[]>> {
  const hv = new HtmlValidate(
    new StaticConfigLoader({
      plugins: [{ name: "uswds-bem", rules: { "uswds/bem-structure": BemStructure } }],
      rules: {
        "uswds/bem-structure": ["error", { fragment: true, classes: { all, bemExceptions: {} } }],
      },
    }),
  );
  const found = new Map<string, Set<string>>();
  for (const [file, html] of files) {
    const report = await hv.validateString(html, file);
    for (const m of report.results[0]?.messages ?? []) {
      const context = m.context as BemContext;
      if (context.severity === "warning") continue;
      if (!found.has(context.cls)) found.set(context.cls, new Set());
      found.get(context.cls)!.add(file.replace(/\.html$/, ""));
    }
  }
  return Object.fromEntries(
    [...found.keys()].sort().map((cls) => [cls, [...found.get(cls)!].sort()]),
  );
}
