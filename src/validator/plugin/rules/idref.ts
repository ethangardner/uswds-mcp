import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import { loadSpecs } from "../../specs/index.js";
import type { ComponentSpec } from "../../specs/schema.js";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { DocumentScope, type IdScope } from "../id-scope.js";
import { classTokens } from "./bem-structure.js";

interface Options {
  /** In a fragment, a target may be elsewhere on the page: warn instead of error. */
  fragment: boolean;
}

/** Attributes holding id references, whether they allow a list (`for` is a list only on `<output>`), and which tags they apply to. */
const IDREF_ATTRIBUTES: Record<string, { list: boolean; tags?: string[] }> = {
  "aria-controls": { list: true },
  "aria-describedby": { list: true },
  "aria-labelledby": { list: true },
  "aria-owns": { list: true },
  "aria-details": { list: true },
  "aria-errormessage": { list: true },
  "aria-activedescendant": { list: false },
  for: { list: false, tags: ["label", "output"] },
  headers: { list: true, tags: ["td", "th"] },
  list: { list: false, tags: ["input"] },
  form: {
    list: false,
    tags: ["button", "fieldset", "input", "object", "output", "select", "textarea"],
  },
};

/** Ids an attribute references; `href` counts only as a same-page `#id`, not `#` or `#top`. */
function referencedIds(el: HtmlElement, attr: string, value: string): string[] {
  if (attr === "href") {
    if (!value.startsWith("#") || value === "#" || value === "#top") return [];
    try {
      return [decodeURIComponent(value.slice(1))];
    } catch {
      return [value.slice(1)];
    }
  }
  const spec = IDREF_ATTRIBUTES[attr];
  if (spec.tags && !spec.tags.includes(el.tagName)) return [];
  const isList = spec.list || (attr === "for" && el.tagName === "output");
  return isList ? value.split(/\s+/).filter(Boolean) : [value].filter(Boolean);
}

/** Reports id references whose target doesn't exist, or isn't the part a spec requires. */
export class Idref extends Rule<UswdsContext, Options> {
  constructor(options: Partial<Options>) {
    super({ fragment: true, ...options });
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "Attributes that reference ids (aria-controls, aria-describedby, aria-labelledby, for, " +
        'headers, list, form, href="#id", …) must point at an element that exists. In a whole ' +
        "document a missing target is an error. In fragment mode it's a warning, because a " +
        "snippet can reference something elsewhere on the page. When a component spec declares " +
        "a reference (an accordion button controls a .usa-accordion__content), the target must " +
        "also be that part.",
    };
  }

  setup(): void {
    const specRefs = new Map<
      string,
      Array<{ spec: ComponentSpec; part: string; attr: string; target: string }>
    >();
    for (const spec of loadSpecs()) {
      for (const [part, def] of Object.entries(spec.parts)) {
        for (const [attr, rule] of Object.entries({ ...def.attributes, ...def.aria })) {
          if (!rule.idref) continue;
          const refs = specRefs.get(def.class) ?? [];
          specRefs.set(def.class, [...refs, { spec, part, attr, target: rule.idref }]);
        }
      }
    }

    this.on("dom:ready", ({ document }) => {
      const scopeFor = DocumentScope.forDocument(document);
      for (const el of document.querySelectorAll("*")) {
        const scope = scopeFor(el);
        for (const attr of [...Object.keys(IDREF_ATTRIBUTES), "href"]) {
          const value = el.getAttributeValue(attr);
          if (value === null || isDynamic(value)) continue;
          for (const id of referencedIds(el, attr, value)) {
            if (!scope.resolve(id)) this.reportMissing(el, attr, id);
          }
        }
        this.checkSpecRefs(el, scope, specRefs);
      }
    });
  }

  private reportMissing(el: HtmlElement, attr: string, id: string): void {
    const location = el.getAttribute(attr)?.valueLocation ?? null;
    const shown = attr === "href" ? `#${id}` : el.getAttributeValue(attr);
    if (this.options.fragment) {
      const message = `${attr}="${shown}" points at id "${id}", which isn't in this fragment. Make sure it exists on the page.`;
      this.report(el, message, location, { severity: "warning" });
    } else {
      this.report(el, `${attr}="${shown}" points at id "${id}", which doesn't exist.`, location);
    }
  }

  private checkSpecRefs(
    el: HtmlElement,
    scope: IdScope,
    specRefs: Map<
      string,
      Array<{ spec: ComponentSpec; part: string; attr: string; target: string }>
    >,
  ): void {
    const classes = classTokens(el).map((t) => t.item);
    for (const ref of classes.flatMap((c) => specRefs.get(c) ?? [])) {
      const def = ref.spec.parts[ref.part];
      if (def.composedBy?.some((c) => classes.includes(c))) continue;
      const value = el.getAttributeValue(ref.attr);
      if (value === null || isDynamic(value)) continue;
      const targetClass = ref.spec.parts[ref.target].class;
      for (const id of value.split(/\s+/).filter(Boolean)) {
        const target = scope.resolve(id);
        if (!target || target.classList.contains(targetClass)) continue;
        this.report(
          el,
          `"${def.class}" ${ref.attr} must point at a "${targetClass}", but "${id}" is a <${target.tagName}>.`,
          el.getAttribute(ref.attr)?.valueLocation ?? null,
          {
            component: ref.spec.component,
            part: ref.part,
            docsUrl: `https://designsystem.digital.gov${ref.spec.docs}`,
            source: ref.spec.sources[0],
          },
        );
      }
    }
  }
}
