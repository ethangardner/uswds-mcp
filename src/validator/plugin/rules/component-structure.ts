import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import type { AttributeRule, ComponentSpec, Part } from "../../specs/schema.js";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { partContext, partsOf, type PartMatch } from "../parts.js";

interface Options {
  /** In a fragment, a root-level part whose parent is missing gets a warning, not an error. */
  fragment: boolean;
}

/** Whether an attribute rule covers `tag`; rules without `elements` cover every allowed tag. */
const appliesTo = (rule: AttributeRule, tag: string) =>
  !rule.elements || rule.elements.includes(tag);

/**
 * One part as markup, e.g. `<button type="button" class="usa-accordion__button" …>…</button>`.
 * Built for the part's first allowed element, so attributes scoped to other elements via
 * `elements` (e.g. `href` on a `<a>`) are left out of the example.
 *
 * @param part The part to render, with its required attributes and an id placeholder if needed.
 * @param inner Markup placed inside the element. Passing it, rather than substituting into a
 *   rendered string, keeps it out of the "…" placeholders that stand in for attribute values.
 */
export function partSnippet(part: Part, inner = "…"): string {
  const tag = part.element[0];
  const attr = ([name, rule]: [string, AttributeRule]) =>
    rule.required && appliesTo(rule, tag)
      ? [`${name}="${rule.idref ? "…" : (rule.values?.[0] ?? "…")}"`]
      : [];
  const attrs = [
    ...Object.entries(part.attributes ?? {}).flatMap(attr),
    ...(part.id === "required" ? ['id="…"'] : []),
    `class="${part.class}"`,
    ...Object.entries(part.aria ?? {}).flatMap(attr),
  ];
  return `<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
}

/**
 * Markup for a part, preceded by the sibling it must follow (a checkbox label comes right after
 * its input) so the result satisfies the part's `previousSibling` rule too.
 *
 * @param spec The component spec that owns the parts.
 * @param name The part `markup` is a rendering of.
 * @param markup The part's own markup.
 */
function afterPreviousSibling(spec: ComponentSpec, name: string, markup: string): string {
  const sibling = spec.parts[name].previousSibling;
  return sibling ? `${partSnippet(spec.parts[sibling])}\n${markup}` : markup;
}

/** `name` and its ancestors below `top`, innermost first; stops if a spec's parent chain loops. */
function chainBelow(spec: ComponentSpec, name: string, top: string): string[] {
  const chain = [name];
  for (
    let parent = spec.parts[name].parent?.part;
    parent && parent !== top && !chain.includes(parent);
    parent = spec.parts[parent].parent?.part
  ) {
    chain.push(parent);
  }
  return chain;
}

/**
 * A part as markup with everything the spec requires inside it: each required child, wrapped in
 * its own parent chain up to this part, and so on down. A suggestion that omitted any of that
 * would trade one "must contain" error for another.
 *
 * @param spec The component spec that owns the parts.
 * @param name The part to render.
 * @param provided Ready-made markup for parts the caller already has, keyed by part name. They
 *   are placed inside this part, and any required child they contain isn't rendered a second time.
 * @param seen Parts being rendered further up, so a spec whose required children loop terminates.
 * @returns Markup for `name`.
 */
export function completeSnippet(
  spec: ComponentSpec,
  name: string,
  provided: Record<string, string> = {},
  seen: ReadonlySet<string> = new Set(),
): string {
  const part = spec.parts[name];
  if (seen.has(name)) return partSnippet(part);
  const inside = new Set(seen).add(name);
  const built = (part.requiredChildren ?? [])
    .map((child) => chainBelow(spec, child, name))
    .filter((chain) => !chain.some((p) => p in provided))
    .map((chain) =>
      chain
        .slice(1)
        .reduce(
          (markup, ancestor, i) => completeSnippet(spec, ancestor, { [chain[i]]: markup }, inside),
          completeSnippet(spec, chain[0], {}, inside),
        ),
    );
  const content = [...built, ...Object.values(provided)].join("");
  return afterPreviousSibling(spec, name, partSnippet(part, content || "…"));
}

/**
 * A part inside its parent, then that parent inside its own, up to the top of the spec. Each
 * ancestor comes with everything the spec requires of it, so the result satisfies the spec on
 * its own. Where an ancestor already requires the part (the accordion root requires the button
 * that sits in its heading), the part is rendered as that ancestor's required content.
 *
 * @param spec The component spec that owns the parts.
 * @param name The part that is missing its parent.
 * @returns Markup for the outermost ancestor containing the part, or the part itself when it has
 *   no parent.
 */
export function wrapInParents(spec: ComponentSpec, name: string): string {
  const seen = new Set([name]);
  let [markup, current] = [completeSnippet(spec, name), name];
  for (let parent = spec.parts[name].parent?.part; parent && !seen.has(parent); ) {
    const ancestor = parent;
    seen.add(ancestor);
    const required = (spec.parts[ancestor].requiredChildren ?? []).some((child) =>
      chainBelow(spec, child, ancestor).includes(current),
    );
    markup = completeSnippet(spec, ancestor, required ? {} : { [current]: markup });
    [current, parent] = [ancestor, spec.parts[ancestor].parent?.part];
  }
  return markup;
}

const tagList = (tags: string[]) =>
  tags.length > 2 && tags.every((t) => /^h[1-6]$/.test(t))
    ? "<h1>–<h6>"
    : tags.map((t) => `<${t}>`).join(" or ");

/** Whether the element contains any of the tags; false when there are none to look for. */
const wraps = (el: HtmlElement, tags: string[] = []) =>
  tags.length > 0 && el.querySelector(tags.join(",")) !== null;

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
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        for (const match of partsOf(el)) this.checkPart(el, match);
      }
    });
  }

  private checkPart(el: HtmlElement, match: PartMatch) {
    const { spec, name, part } = match;
    const context: UswdsContext = { ...partContext(match), expected: partSnippet(part) };
    const report = (message: string, extra: UswdsContext = {}) =>
      this.report(el, message, null, { ...context, ...extra });
    const cls = `"${part.class}"`;

    // Attribute rules describe the right element, so on the wrong one they'd only add noise.
    const rightTag = part.element.includes(el.tagName);
    // A landmark part's element is uswds/landmark-semantics's to report, with a landmark message.
    if (!rightTag && !part.landmark) {
      report(`${cls} must be a ${tagList(part.element)}, not a <${el.tagName}>.`);
    }

    const attributes = rightTag ? Object.entries(part.attributes ?? {}) : [];
    for (const [attr, rule] of attributes) {
      if (!appliesTo(rule, el.tagName)) continue;
      // A valueless attribute (`<button type>`) has a null value but is present, so it counts as "".
      const value = el.getAttributeValue(attr) ?? "";
      const why = rule.reason ? ` ${rule.reason}` : "";
      if (rule.forbidden && el.hasAttribute(attr)) {
        report(`${cls} must not have "${attr}".${why}`);
      } else if (rule.required && !el.hasAttribute(attr) && !wraps(el, rule.unlessContains)) {
        const example = rule.values ? `${attr}="${rule.values[0]}"` : `"${attr}"`;
        report(`${cls} is missing the required attribute ${example}.${why}`);
      } else if (
        rule.values &&
        el.hasAttribute(attr) &&
        !isDynamic(value) &&
        !rule.values.includes(value)
      ) {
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
            expected: wrapInParents(spec, name),
            ...(atRoot ? { severity: "warning" } : {}),
          },
        );
      }
    }

    if (part.previousSibling) {
      const sibling = spec.parts[part.previousSibling];
      if (!el.previousSibling?.classList.contains(sibling.class)) {
        report(`${cls} must come right after its "${sibling.class}".`, {
          expected: `${partSnippet(sibling)}\n${partSnippet(part)}`,
        });
      }
    }

    for (const { selector, min, reason } of part.requiredElements ?? []) {
      const found = el.querySelectorAll(selector).length;
      if (found < min) {
        const what = min > 1 ? `${min} "${selector}" elements` : `a "${selector}"`;
        report(`"${part.class}" must contain ${what}. ${reason}`);
      }
    }

    for (const child of part.requiredChildren ?? []) {
      const childClass = spec.parts[child].class;
      if (!el.querySelector(`.${childClass}`)) {
        report(`"${part.class}" must contain a "${childClass}".`, {
          expected: completeSnippet(spec, name),
        });
      }
    }
  }
}
