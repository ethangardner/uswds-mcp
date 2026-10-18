import { loadSpecs } from "../specs/index.js";
import type { ComponentSpec } from "../specs/schema.js";
import { goldenCases, type GoldenCase } from "./golden.js";
import { mutate, type Mutated, type Mutation } from "./mutate.js";

/**
 * Golden renders of the spec's package, so specs are checked against their own reference
 * markup. A package whose renders never contain its root part (usa-nav's `<nav>` only renders
 * inside the header) falls back to every golden render that does.
 */
export function specGoldenCases(pkg: string, ref?: string): GoldenCase[] {
  const spec = specFor(pkg);
  const all = goldenCases(ref);
  const own = all.filter((g) => g.id.startsWith(`${spec.package}/`));
  const root = new RegExp(`class="(?:[^"]*\\s)?${Object.values(spec.parts)[0].class}[\\s"]`);
  return own.some((g) => root.test(g.html)) ? own : all.filter((g) => root.test(g.html));
}

/**
 * The spec for a package (`usa-nav`). Component slugs are not accepted: header.json and nav.json
 * both declare `"component": "header"`, so only the package is unique.
 */
export function specFor(pkg: string): ComponentSpec {
  const spec = loadSpecs().find((s) => s.package === pkg);
  if (!spec) throw new Error(`No spec for package "${pkg}"`);
  return spec;
}

/**
 * Mutations derived from a spec, one row per (golden render × break) that applies:
 * - `swapElement` for every part, to a tag the part doesn't allow;
 * - `dropParent` for every part with a parent, unwrapping the parent;
 * - `removeAttribute` for every required id and required attribute (attributes scoped to some
 *   `elements` are skipped, since the first match may be another tag).
 * Each row names the rule that should fire on `mutated.line`: `uswds/component-structure`, or
 * `uswds/landmark-semantics` for an element swap on a landmark part.
 */
export function specMutationCases(
  pkg: string,
  ref?: string,
): Array<{ id: string; mutation: Mutation; mutated: Mutated; ruleId: string }> {
  const spec = specFor(pkg);
  const swapRule = (landmark: unknown) =>
    landmark ? "uswds/landmark-semantics" : "uswds/component-structure";
  const mutations: Array<Mutation & { ruleId?: string }> = Object.values(spec.parts).flatMap(
    (part) => [
      {
        type: "swapElement" as const,
        cls: part.class,
        to: ["div", "span", "p", "section"].find((t) => !part.element.includes(t))!,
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
      ...(part.id === "required"
        ? [{ type: "removeAttribute" as const, cls: part.class, attr: "id" }]
        : []),
      ...Object.entries(part.attributes ?? {})
        .filter(([, rule]) => rule.required && !rule.elements)
        .map(([attr]) => ({ type: "removeAttribute" as const, cls: part.class, attr })),
    ],
  );
  return specGoldenCases(pkg, ref).flatMap(({ id, html }) =>
    mutations.flatMap((mutation) => {
      const mutated = mutate(html, mutation);
      const ruleId = mutation.ruleId ?? "uswds/component-structure";
      return mutated ? [{ id, mutation, mutated, ruleId }] : [];
    }),
  );
}
