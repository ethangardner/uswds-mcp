import { HtmlValidate, Rule, StaticConfigLoader, type HtmlElement } from "html-validate";
import docs from "../plugin/docs.json" with { type: "json" };
import type { AttributeRule, ComponentSpec, Part } from "../specs/schema.js";

/** Attributes whose value is a list of ids. */
const IDREF_ATTRS = ["aria-controls", "aria-describedby", "aria-labelledby", "for", "headers"];
/** Attributes that are content (an id's value, a label's text), not structure. */
const SKIPPED = new Set(["class", "id", "style", "href", "src", "alt", "title", "name", "value"]);

interface Observation {
  tag: string;
  attrs: Map<string, string>;
  /** Nearest ancestor part class, and whether it's the direct parent. */
  parent: { cls: string; direct: boolean } | null;
  /** Part class of each idref attribute's first target. */
  targets: Map<string, string | null>;
}

const partName = (pkg: string, cls: string) =>
  cls === pkg
    ? "root"
    : cls.slice(pkg.length + 2).replace(/[_-]+([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** Every occurrence of each base part class (`usa-x`, `usa-x__e`; not modifiers) of a package. */
async function observe(pkg: string, renders: Array<{ html: string }>) {
  const seen = new Map<string, Observation[]>();
  const isPart = (c: string) => (c === pkg || c.startsWith(`${pkg}__`)) && !c.includes("--");
  const partOf = (el: HtmlElement | null) =>
    (el?.getAttributeValue("class") ?? "").split(/\s+/).find(isPart) ?? null;

  class Collect extends Rule {
    setup() {
      this.on("dom:ready", ({ document }) => {
        const ids = new Map(
          document.querySelectorAll("[id]").map((e) => [e.getAttributeValue("id"), e]),
        );
        for (const el of document.querySelectorAll("[class]")) {
          const cls = partOf(el);
          if (!cls) continue;
          let ancestor = el.parent;
          while (ancestor && !ancestor.isRootElement() && !partOf(ancestor))
            ancestor = ancestor.parent;
          const parentCls = ancestor && !ancestor.isRootElement() ? partOf(ancestor) : null;
          const attrs = new Map(el.attributes.map((a) => [a.key, String(a.value ?? "")]));
          const targets = new Map(
            IDREF_ATTRS.filter((a) => attrs.has(a)).map((a) => [
              a,
              partOf(ids.get(attrs.get(a)!.split(/\s+/)[0]) ?? null),
            ]),
          );
          const obs = {
            tag: el.tagName,
            attrs,
            targets,
            parent: parentCls ? { cls: parentCls, direct: ancestor === el.parent } : null,
          };
          seen.set(cls, [...(seen.get(cls) ?? []), obs]);
        }
      });
    }
  }
  const hv = new HtmlValidate(
    new StaticConfigLoader({
      plugins: [{ name: "c", rules: { "c/collect": Collect } }],
      rules: { "c/collect": "error" },
    }),
  );
  for (const { html } of renders) await hv.validateString(html, "golden.html");
  return seen;
}

/** Facts that hold in every observation of one part. */
function partFacts(pkg: string, cls: string, obs: Observation[]): Part {
  const always = [...obs[0].attrs.keys()].filter((a) => obs.every((o) => o.attrs.has(a))).sort();
  const attributes: Record<string, AttributeRule> = {};
  const aria: Record<string, AttributeRule> = {};
  for (const name of always) {
    if (SKIPPED.has(name)) continue;
    const target = obs[0].targets.get(name);
    const sameTarget = target && obs.every((o) => o.targets.get(name) === target);
    const values = [...new Set(obs.map((o) => o.attrs.get(name)!))].sort();
    const rule: AttributeRule = sameTarget
      ? { required: true, idref: partName(pkg, target) }
      : name.startsWith("aria-") || values.length === 1
        ? { required: true, values }
        : { required: true };
    (name.startsWith("aria-") ? aria : attributes)[name] = rule;
  }
  const parent = obs[0].parent;
  const sameParent = parent && obs.every((o) => o.parent?.cls === parent.cls);
  return {
    class: cls,
    element: [...new Set(obs.map((o) => o.tag))].sort(),
    ...(Object.keys(attributes).length ? { attributes } : {}),
    ...(Object.keys(aria).length ? { aria } : {}),
    ...(always.includes("id") ? { id: "required" as const } : {}),
    ...(sameParent
      ? { parent: { part: partName(pkg, parent.cls), direct: obs.every((o) => o.parent?.direct) } }
      : {}),
  };
}

/**
 * A candidate spec for a package: every fact about its part classes that holds in all of its
 * golden renders. It's a starting point for review, never written to `src/validator/specs/`.
 *
 * @param pkg - Package name, e.g. `usa-accordion`; its block classes are the parts.
 * @param renders - The package's golden renders, with the template each came from.
 */
export async function candidateSpec(
  pkg: string,
  renders: Array<{ template: string; html: string }>,
): Promise<ComponentSpec> {
  const seen = await observe(pkg, renders);
  const parts = Object.fromEntries(
    [...seen.keys()].sort().map((cls) => [partName(pkg, cls), partFacts(pkg, cls, seen.get(cls)!)]),
  );
  // Drop references to parts that aren't parts here, so the candidate is schema-valid.
  for (const part of Object.values(parts)) {
    if (part.parent && !parts[part.parent.part]) delete part.parent;
  }
  const slug = (docs as Record<string, string>)[pkg] ?? pkg.replace(/^_?usa-/, "");
  return {
    $schema: "../../../../schemas/component-spec.schema.json",
    generated: true,
    component: slug,
    package: pkg,
    docs: `/components/${slug}/`,
    sources: [...new Set(renders.map((r) => r.template))].sort(),
    parts,
  };
}

/**
 * Whether the goldens are consistent with a spec's parent claim. A direct claim needs the
 * candidate's nearest part ancestor to be that part; a descendant claim holds anywhere up the
 * candidate's chain of part ancestors.
 */
function holdsParent(
  claim: { part: string; direct: boolean },
  spec: ComponentSpec,
  c: Part,
  candidate: ComponentSpec,
): boolean {
  const want = spec.parts[claim.part]?.class;
  const chain: string[] = [];
  for (
    let p = c.parent;
    p && !chain.includes(candidate.parts[p.part].class);
    p = candidate.parts[p.part].parent
  ) {
    chain.push(candidate.parts[p.part].class);
  }
  return claim.direct ? chain[0] === want : chain.includes(want);
}

const tags = (t: string[]) => t.map((x) => `<${x}>`).join(", ");

/**
 * Compare a committed spec with its candidate: facts the goldens show that the spec lacks,
 * spec claims the goldens contradict (likely spec bugs), and spec parts no render has (fine
 * when a docs source supports them).
 */
export function diffSpec(spec: ComponentSpec, candidate: ComponentSpec) {
  const missing: string[] = [];
  const contradictions: string[] = [];
  const byClass = new Map(Object.entries(spec.parts).map(([name, p]) => [p.class, { name, p }]));
  for (const [cname, c] of Object.entries(candidate.parts)) {
    const found = byClass.get(c.class);
    if (!found) {
      missing.push(`part ${cname} (${c.class})`);
      continue;
    }
    const { name, p } = found;
    const outside = c.element.filter((t) => !p.element.includes(t));
    if (outside.length)
      contradictions.push(`${name}: goldens use ${tags(outside)}, spec allows ${tags(p.element)}`);
    for (const [attr, rule] of Object.entries({ ...c.attributes, ...c.aria })) {
      // role and a landmark's name live in their own spec fields, not attributes/aria.
      if (attr === "role" && (p.role?.required || p.role?.allowed)) continue;
      if (/^aria-label(ledby)?$/.test(attr) && p.landmark?.accessibleName === "required") continue;
      const claim = p.attributes?.[attr] ?? p.aria?.[attr];
      const shown = rule.values?.length === 1 ? `${attr}="${rule.values[0]}"` : attr;
      if (!claim) missing.push(`${name}: attribute ${shown} in every render`);
      else if (claim.values && rule.values?.some((v) => !claim.values!.includes(v))) {
        contradictions.push(
          `${name}: goldens use ${attr}=${rule.values.join("|")}, spec allows ${claim.values.join("|")}`,
        );
      }
    }
    if (p.parent && c.parent && !holdsParent(p.parent, spec, c, candidate)) {
      const how = p.parent.direct ? "directly in" : "inside";
      contradictions.push(
        `${name}: goldens nest it in ${candidate.parts[c.parent.part].class}, spec says ${how} ${spec.parts[p.parent.part].class}`,
      );
    }
  }
  const observed = new Set(Object.values(candidate.parts).map((c) => c.class));
  const cited = spec.sources.some((s) => s.startsWith("uswds-site/"));
  const unobservable = Object.entries(spec.parts)
    .filter(([, p]) => !observed.has(p.class))
    .map(
      ([name, p]) =>
        `${name} (${p.class}): not a generated part (a modifier, another block's class, or not rendered); ${cited ? "covered by a docs source" : "cite a docs source"}`,
    );
  return { missing, contradictions, unobservable };
}
