import { loadSpecs } from "../specs/index.js";
import type { ComponentSpec } from "../specs/schema.js";
import { goldenCases, type GoldenCase } from "./golden.js";
import { mutate, type Mutated, type Mutation } from "./mutate.js";

/** A golden render of the spec's package; specs are checked against their own reference markup. */
export function specGoldenCases(component: string): GoldenCase[] {
  const spec = specFor(component);
  return goldenCases().filter((g) => g.id.startsWith(`${spec.package}/`));
}

export function specFor(component: string): ComponentSpec {
  const spec = loadSpecs().find((s) => s.component === component);
  if (!spec) throw new Error(`No spec for "${component}"`);
  return spec;
}

/**
 * Mutations derived from a spec, one row per (golden render × break) that applies:
 * - `swapElement` for every part, to a tag the part doesn't allow;
 * - `dropParent` for every part with a parent, unwrapping the parent;
 * - `removeAttribute` for every required attribute.
 * Every row's mutation should make `uswds/component-structure` fire on `mutated.line`.
 */
export function specMutationCases(
  component: string,
): Array<{ id: string; mutation: Mutation; mutated: Mutated }> {
  const spec = specFor(component);
  const mutations: Mutation[] = Object.values(spec.parts).flatMap((part) => [
    { type: "swapElement", cls: part.class, to: part.element.includes("div") ? "span" : "div" },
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
  ]);
  return specGoldenCases(component).flatMap(({ id, html }) =>
    mutations.flatMap((mutation) => {
      const mutated = mutate(html, mutation);
      return mutated ? [{ id, mutation, mutated }] : [];
    }),
  );
}
