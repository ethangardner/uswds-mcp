import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { DocumentScope, type IdScope } from "../id-scope.js";
import { partContext, partsOf } from "../parts.js";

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

/** Edit distance between two short strings, counting a swap of adjacent characters as one edit. */
function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      if (swapped) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** Shortest id compared for typos: short ids are all within an edit of each other. */
const MIN_TYPO_LENGTH = 4;

/** Whether `id` is within one edit of an id the snippet defines, so the link is probably misspelled. */
function looksLikeTypo(id: string, scope: IdScope): boolean {
  if (id.length < MIN_TYPO_LENGTH) return false;
  return scope.ids().some((known) => known !== id && editDistance(id, known) <= 1);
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
        "snippet can reference something elsewhere on the page; a same-page href is only info, " +
        "unless it is one edit from an id the snippet defines (a probable typo). When a component spec declares " +
        "a reference (an accordion button controls a .usa-accordion__content), the target must " +
        "also be that part.",
    };
  }

  setup(): void {
    this.on("dom:ready", ({ document }) => {
      const scopeFor = DocumentScope.forDocument(document);
      for (const el of document.querySelectorAll("*")) {
        const scope = scopeFor(el);
        for (const attr of [...Object.keys(IDREF_ATTRIBUTES), "href"]) {
          const value = el.getAttributeValue(attr);
          if (value === null || isDynamic(value)) continue;
          for (const id of referencedIds(el, attr, value)) {
            if (!scope.resolve(id)) this.reportMissing(el, attr, id, scope);
          }
        }
        this.checkSpecRefs(el, scope);
      }
    });
  }

  private reportMissing(el: HtmlElement, attr: string, id: string, scope: IdScope): void {
    const location = el.getAttribute(attr)?.valueLocation ?? null;
    const shown = attr === "href" ? `#${id}` : el.getAttributeValue(attr);
    if (this.options.fragment) {
      const message = `${attr}="${shown}" points at id "${id}", which isn't in this fragment. Make sure it exists on the page.`;
      // A same-page link may target the surrounding page, so it's only info. A near miss of an id
      // the snippet does define (`#mian` beside `id="main"`) is a typo and stays a warning.
      const external = attr === "href" && !looksLikeTypo(id, scope);
      this.report(el, message, location, { severity: external ? "info" : "warning" });
    } else {
      this.report(el, `${attr}="${shown}" points at id "${id}", which doesn't exist.`, location);
    }
  }

  private checkSpecRefs(el: HtmlElement, scope: IdScope): void {
    for (const match of partsOf(el)) {
      const refs = Object.entries({ ...match.part.attributes, ...match.part.aria });
      for (const [attr, rule] of refs) {
        const value = rule.idref ? el.getAttributeValue(attr) : null;
        if (value === null || isDynamic(value)) continue;
        const targetClass = match.spec.parts[rule.idref!].class;
        // A list (aria-describedby="hint error") needs one id that is the part, not all of them.
        const targets = value.split(/\s+/).flatMap((id) => scope.resolve(id) ?? []);
        if (!targets.length || targets.some((t) => t.classList.contains(targetClass))) continue;
        const found = targets.map((t) => `a <${t.tagName}>`).join(", ");
        this.report(
          el,
          `"${match.part.class}" ${attr} must point at a "${targetClass}", but "${value}" is ${found}.`,
          el.getAttribute(attr)?.valueLocation ?? null,
          partContext(match),
        );
      }
    }
  }
}
