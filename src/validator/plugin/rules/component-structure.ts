import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import { loadSpecs } from "../../specs/index.js";
import type { AttributeRule, ComponentSpec, Part } from "../../specs/schema.js";
import type { UswdsContext } from "../context.js";
import { classTokens } from "./bem-structure.js";

interface Options {
  /** In a fragment, a root-level part whose parent is missing gets a warning, not an error. */
  fragment: boolean;
}

const DOCS_BASE = "https://designsystem.digital.gov";

/**
 * One part as markup, e.g. `<button type="button" class="usa-accordion__button" …>…</button>`.
 *
 * @param part The part to render, with its required attributes and an id placeholder if needed.
 * @param inner Markup placed inside the element. Passing it, rather than substituting into a
 *   rendered string, keeps it out of the "…" placeholders that stand in for attribute values.
 */
export function partSnippet(part: Part, inner = "…"): string {
  const attr = ([name, rule]: [string, AttributeRule]) =>
    rule.required ? [`${name}="${rule.idref ? "…" : (rule.values?.[0] ?? "…")}"`] : [];
  const attrs = [
    ...Object.entries(part.attributes ?? {}).flatMap(attr),
    ...(part.id === "required" ? ['id="…"'] : []),
    `class="${part.class}"`,
    ...Object.entries(part.aria ?? {}).flatMap(attr),
  ];
  const tag = part.element[0];
  return `<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
}

/**
 * Wraps `inner` in the part's parent, then that parent's parent, up to the top of the spec.
 * Stops if a spec's parent chain loops.
 *
 * @param spec The component spec that owns the parts.
 * @param name The part `inner` is a rendering of.
 * @param inner Markup for the part named `name`.
 * @returns Markup for the outermost ancestor containing `inner`, or `inner` for a top-level part.
 */
export function wrapInParents(spec: ComponentSpec, name: string, inner: string): string {
  const seen = new Set([name]);
  let markup = inner;
  for (let parent = spec.parts[name].parent?.part; parent && !seen.has(parent); ) {
    seen.add(parent);
    markup = partSnippet(spec.parts[parent], markup);
    parent = spec.parts[parent].parent?.part;
  }
  return markup;
}

/**
 * A part containing one of its required children, with the child wrapped in its own parent chain
 * up to this part (so the suggestion satisfies the child's `parent` rule too).
 *
 * @param spec The component spec that owns the parts.
 * @param name The part that is missing the child.
 * @param child The missing required child.
 * @returns Markup for `name` with `child` and any intermediate parents nested inside.
 */
export function withRequiredChild(spec: ComponentSpec, name: string, child: string): string {
  const chain = [child];
  while (chain.length <= Object.keys(spec.parts).length) {
    const parent = spec.parts[chain[chain.length - 1]].parent?.part;
    if (!parent || parent === name) break;
    chain.push(parent);
  }
  const inner = chain.reduce((markup, part) => partSnippet(spec.parts[part], markup), "…");
  return partSnippet(spec.parts[name], inner);
}

const tagList = (tags: string[]) =>
  tags.length > 2 && tags.every((t) => /^h[1-6]$/.test(t))
    ? "<h1>–<h6>"
    : tags.map((t) => `<${t}>`).join(" or ");

const isRoot = (el: HtmlElement) => !el.parent || el.parent.isRootElement();

/** Enforces component structure from specs: tags, attributes, ids, parents, required children. */
export class ComponentStructure extends Rule<UswdsContext, Options> {
  constructor(options: Partial<Options>) {
    super({ fragment: true, ...options });
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "Each USWDS component part (identified by its class) must use the element, attributes, " +
        "and parent that its reference template uses, and contain its required parts. The " +
        "rules come from hand-authored component specs that cite their USWDS sources.",
    };
  }

  setup(): void {
    const parts = new Map<string, Array<{ spec: ComponentSpec; name: string; part: Part }>>();
    for (const spec of loadSpecs()) {
      for (const [name, part] of Object.entries(spec.parts)) {
        parts.set(part.class, [...(parts.get(part.class) ?? []), { spec, name, part }]);
      }
    }

    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        const classes = classTokens(el).map((t) => t.item);
        for (const match of classes.flatMap((c) => parts.get(c) ?? [])) {
          if (match.part.composedBy?.some((c) => classes.includes(c))) continue;
          this.checkPart(el, match);
        }
      }
    });
  }

  private checkPart(
    el: HtmlElement,
    { spec, name, part }: { spec: ComponentSpec; name: string; part: Part },
  ) {
    const context: UswdsContext = {
      component: spec.component,
      part: name,
      docsUrl: `${DOCS_BASE}${spec.docs}`,
      source: spec.sources[0],
      expected: partSnippet(part),
    };
    const report = (message: string, extra: UswdsContext = {}) =>
      this.report(el, message, null, { ...context, ...extra });
    const cls = `"${part.class}"`;

    // Attribute rules describe the right element, so on the wrong one they'd only add noise.
    const rightTag = part.element.includes(el.tagName);
    if (!rightTag) {
      report(`${cls} must be a ${tagList(part.element)}, not a <${el.tagName}>.`);
    }

    for (const [attr, rule] of rightTag ? Object.entries(part.attributes ?? {}) : []) {
      // A valueless attribute (`<button type>`) has a null value but is present, so it counts as "".
      const value = el.getAttributeValue(attr) ?? "";
      const why = rule.reason ? ` ${rule.reason}` : "";
      if (rule.forbidden && el.hasAttribute(attr)) {
        report(`${cls} must not have "${attr}".${why}`);
      } else if (rule.required && !el.hasAttribute(attr)) {
        const example = rule.values ? `${attr}="${rule.values[0]}"` : `"${attr}"`;
        report(`${cls} is missing the required attribute ${example}.${why}`);
      } else if (rule.values && el.hasAttribute(attr) && !rule.values.includes(value)) {
        report(
          `${cls} has ${attr}="${value}"; use ${rule.values.map((v) => `${attr}="${v}"`).join(" or ")}.`,
        );
      }
    }

    if (part.id === "required" && !el.getAttributeValue("id")) {
      report(`${cls} must have an id.`);
    }

    if (part.parent) {
      const parentClass = spec.parts[part.parent.part].class;
      const ok = part.parent.direct
        ? el.parent?.classList.contains(parentClass)
        : el.parent?.closest(`.${parentClass}`);
      if (!ok) {
        const relation = part.parent.direct ? "a direct child" : "inside";
        const atRoot = this.options.fragment && isRoot(el);
        report(
          `${cls} must be ${relation} of "${parentClass}" (${tagList(spec.parts[part.parent.part].element)}).`,
          {
            expected: wrapInParents(spec, name, partSnippet(part)),
            ...(atRoot ? { severity: "warning" } : {}),
          },
        );
      }
    }

    for (const child of part.requiredChildren ?? []) {
      const childClass = spec.parts[child].class;
      if (!el.querySelector(`.${childClass}`)) {
        report(`"${part.class}" must contain a "${childClass}".`, {
          expected: withRequiredChild(spec, name, child),
        });
      }
    }
  }
}
