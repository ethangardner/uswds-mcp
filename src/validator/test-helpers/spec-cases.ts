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
 * - `removeAttribute` for every required attribute.
 * Each row names the rule that should fire on `mutated.line`: `uswds/component-structure`, or
 * `uswds/landmark-semantics` for an element swap on a landmark part.
 */
export function specMutationCases(
  key: string,
): Array<{ id: string; mutation: Mutation; mutated: Mutated; ruleId: string }> {
  const spec = specFor(key);
  const swapRule = (landmark: unknown) =>
    landmark ? "uswds/landmark-semantics" : "uswds/component-structure";
  const mutations: Array<Mutation & { ruleId?: string }> = Object.values(spec.parts).flatMap(
    (part) => [
      {
        type: "swapElement" as const,
        cls: part.class,
        to: part.element.includes("div") ? "span" : "div",
        ruleId: swapRule(part.landmark),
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
      ...Object.entries(part.attributes ?? {})
        .filter(([, rule]) => rule.required)
        .map(([attr]) => ({ type: "removeAttribute" as const, cls: part.class, attr })),
    ],
  );
  return specGoldenCases(key).flatMap(({ id, html }) =>
    mutations.flatMap((mutation) => {
      const mutated = mutate(html, mutation);
      const ruleId = mutation.ruleId ?? "uswds/component-structure";
      return mutated ? [{ id, mutation, mutated, ruleId }] : [];
    }),
  );
}
