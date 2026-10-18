import { DOMTokenList, Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { blockOf, componentForBlock, type UswdsContext } from "../context.js";

export interface BemStructureOptions {
  /** A fragment's root elements may sit inside a block outside the snippet: warn, don't error. */
  fragment: boolean;
  /**
   * Vocabulary to check against. Defaults to the loaded reference data; the generator passes
   * its own while computing `bemExceptions` for a ref that has no data yet.
   */
  classes?: { all: string[]; bemExceptions: Record<string, string[]> };
}

export type BemContext = UswdsContext & { cls: string };

/** Class tokens of an element with their source locations. */
export function classTokens(el: HtmlElement) {
  const attr = el.getAttribute("class");
  if (!attr || typeof attr.value !== "string" || !attr.valueLocation) return [];
  return [...new DOMTokenList(attr.value, attr.valueLocation).iterator()];
}

const isRoot = (el: HtmlElement) => !el.parent || el.parent.isRootElement();

/**
 * Enforces BEM structure: a modifier `usa-X--m` needs `usa-X` on the same element, and an
 * element `usa-X__e` needs an ancestor with block class `usa-X`.
 */
export class BemStructure extends Rule<BemContext, BemStructureOptions> {
  constructor(options: Partial<BemStructureOptions>) {
    super({ fragment: true, ...options });
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "USWDS classes follow BEM. A modifier (`usa-button--outline`) only works next to its " +
        "base class (`usa-button`) on the same element, and an element class " +
        "(`usa-card__body`) only works inside its block (`.usa-card`). In fragment mode, an " +
        "element class on a root element is a warning, since its block may be outside the " +
        "snippet. Exceptions are derived from USWDS's own reference renders.",
    };
  }

  setup(): void {
    const { all, bemExceptions } = this.options.classes ?? loadReferenceData().classes;
    const known = new Set(all);
    const skip = (cls: string) => !known.has(cls) || cls in bemExceptions;

    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        const tokens = classTokens(el);
        for (const { item: cls, location } of tokens) {
          if (!cls.startsWith("usa-") || skip(cls)) continue;
          const docs = componentForBlock(blockOf(cls)) ?? {};
          const [base, modifier] = cls.split(/--(.*)/s);

          if (modifier !== undefined && known.has(base) && !tokens.some((t) => t.item === base)) {
            const others = tokens.map((t) => t.item).filter((t) => t !== cls);
            this.report(
              el,
              `"${cls}" is a modifier of "${base}", which must be on the same element.`,
              location,
              { ...docs, cls, expected: `class="${[...others, base, cls].join(" ")}"` },
            );
          }

          const element = base.includes("__") ? base : null;
          const block = blockOf(cls);
          if (!element || !known.has(block) || el.parent?.closest(`.${block}`)) continue;
          const atRoot = this.options.fragment && isRoot(el);
          const tag = el.tagName;
          this.report(
            el,
            `"${element}" must be inside an element with class "${block}".`,
            location,
            {
              ...docs,
              cls,
              expected: `<div class="${block}">…<${tag} class="${element}">…</${tag}>…</div>`,
              ...(atRoot ? { severity: "warning" as const } : {}),
            },
          );
        }
      }
    });
  }
}
