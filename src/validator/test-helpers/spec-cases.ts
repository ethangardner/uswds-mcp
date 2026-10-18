import { loadSpecs } from "../specs/index.js";
import type { ComponentSpec } from "../specs/schema.js";
import { goldenCases, type GoldenCase } from "./golden.js";
import { mutate, type Mutated, type Mutation } from "./mutate.js";

/**
 * Golden renders of the spec's package, so specs are checked against their own reference
 * markup. A package whose renders never contain its root part (usa-nav's `<nav>` only renders
 * inside the header) falls back to every golden render that does.
 */
export function specGoldenCases(key: string): GoldenCase[] {
  const spec = specFor(key);
  const own = goldenCases().filter((g) => g.id.startsWith(`${spec.package}/`));
  const root = new RegExp(`class="(?:[^"]*\\s)?${Object.values(spec.parts)[0].class}[\\s"]`);
  return own.some((g) => root.test(g.html)) ? own : goldenCases().filter((g) => root.test(g.html));
}

/** The spec for a package (`usa-nav`) or, failing that, a component slug (`header`). */
export function specFor(key: string): ComponentSpec {
  const specs = loadSpecs();
  const spec = specs.find((s) => s.package === key) ?? specs.find((s) => s.component === key);
  if (!spec) throw new Error(`No spec for "${key}"`);
  return spec;
}

/**
 * Mutations derived from a spec, one row per (golden render × break) that applies:
 * - `swapElement` for every part, to a tag the part doesn't allow;
 * - `dropParent` for every part with a parent, unwrapping the parent;
 * - `removeAttribute` for every required id and required attribute (attributes scoped to some
 *   `elements` are skipped, since the first match may be another tag).
 * Every row's mutation should make `uswds/component-structure` fire on `mutated.line`.
 */
export function specMutationCases(
  key: string,
): Array<{ id: string; mutation: Mutation; mutated: Mutated }> {
  const spec = specFor(key);
  const mutations: Mutation[] = Object.values(spec.parts).flatMap((part) => [
    {
      type: "swapElement" as const,
      cls: part.class,
      to: ["div", "span", "p", "section"].find((t) => !part.element.includes(t))!,
    },
    ...(part.parent
      ? [
          {
            type: "dropParent" as const,
            cls: spec.parts[part.parent.part].class,
            child: part.class,
          },
        ]
      : []),
    ...(part.id === "required"
      ? [{ type: "removeAttribute" as const, cls: part.class, attr: "id" }]
      : []),
    ...Object.entries(part.attributes ?? {})
      .filter(([, rule]) => rule.required && !rule.elements)
      .map(([attr]) => ({ type: "removeAttribute" as const, cls: part.class, attr })),
  ]);
  return specGoldenCases(key).flatMap(({ id, html }) =>
    mutations.flatMap((mutation) => {
      const mutated = mutate(html, mutation);
      return mutated ? [{ id, mutation, mutated }] : [];
    }),
  );
}
