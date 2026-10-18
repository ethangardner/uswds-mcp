import { DOMTokenList, Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { blockOf, componentForBlock, type UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";

export interface BemStructureOptions {
  /** A fragment's root elements may sit inside a block outside the snippet: warn, don't error. */
  fragment: boolean;
  /**
   * Vocabulary to check against. Defaults to the loaded reference data; the generator passes
   * its own while computing `bemExceptions` for a ref that has no data yet.
   */
  classes?: { all: string[]; bemExceptions: Record<string, BemException> };
  /** USWDS ref whose reference data to use; defaults to the newest committed ref. */
  ref?: string;
}

/** Where USWDS's own renders use a class against BEM structure. */
export interface BemException {
  /** Blocks of the nearest `usa-*` ancestor in the golden, or `""` when it has none. */
  parents: string[];
  /** Golden render ids that show it. */
  sources: string[];
}

export type BemContext = UswdsContext & { cls: string; parents: string[] };

/** Class tokens of an element with their source locations, minus dynamic ones. */
export function classTokens(el: HtmlElement) {
  const attr = el.getAttribute("class");
  if (!attr || typeof attr.value !== "string" || !attr.valueLocation) return [];
  // A token built from a Lit expression (`usa-button--${variant}`) is unknown, not wrong.
  return [...new DOMTokenList(attr.value, attr.valueLocation).iterator()].filter(
    (t) => !isDynamic(t.item),
  );
}

const isRoot = (el: HtmlElement) => !el.parent || el.parent.isRootElement();

/**
 * State modifiers USWDS defines once, in usa-input's styles, and applies to other form controls.
 * The textarea branch of usa-input.twig renders `usa-textarea usa-input--error`, and the form
 * test pattern (packages/usa-form/src/test/test-pattern/test-usa-form.twig) puts the error
 * state on `usa-select`, `usa-input-group` and `usa-checkbox__input`. There is no `usa-input` for
 * them to sit next to, so they are valid on any of these controls.
 */
const SHARED_STATE_MODIFIERS = new Set(["usa-input--error", "usa-input--success"]);
const STATEFUL_CONTROLS = new Set([
  "usa-textarea",
  "usa-select",
  "usa-input-group",
  "usa-checkbox__input",
]);

/** Whether `cls` is a shared state modifier on an element whose classes include a form control. */
const isSharedStateModifier = (cls: string, tokens: Array<{ item: string }>) =>
  SHARED_STATE_MODIFIERS.has(cls) && tokens.some((t) => STATEFUL_CONTROLS.has(t.item));

/**
 * Parent element a valid wrapper must have for tags that HTML only allows inside one, so the
 * suggested `expected` markup stays valid.
 */
const WRAPPER_TAGS: Record<string, string> = {
  li: "ul",
  dt: "dl",
  dd: "dl",
  tr: "table",
  thead: "table",
  tbody: "table",
  tfoot: "table",
  caption: "table",
};

/**
 * Blocks of the nearest ancestor that carries a `usa-*` class, which is the context a golden
 * exception is valid in.
 *
 * @returns Its distinct blocks, or `[""]` when no ancestor has one.
 */
export function parentBlocks(el: HtmlElement): string[] {
  for (let node = el.parent; node && !node.isRootElement(); node = node.parent) {
    const blocks = classTokens(node)
      .map((t) => t.item)
      .filter((c) => c.startsWith("usa-"))
      .map(blockOf);
    if (blocks.length) return [...new Set(blocks)];
  }
  return [""];
}

/**
 * In fragment mode, whether the block of an element class may sit above the snippet: the
 * outermost element of the snippet holding `el` is itself an element of that block.
 */
function blockMayBeAbove(el: HtmlElement, block: string) {
  let top = el;
  while (!isRoot(top)) top = top.parent!;
  return classTokens(top).some((t) => t.item.startsWith(`${block}__`));
}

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
        "snippet. Exceptions are derived from USWDS's own reference renders, plus the " +
        "`usa-input--error` and `usa-input--success` states, which USWDS also puts on textareas, " +
        "selects, input groups, and checkbox inputs.",
    };
  }

  setup(): void {
    const { all, bemExceptions } =
      this.options.classes ?? loadReferenceData(this.options.ref).classes;
    const known = new Set(all);
    const skip = (cls: string, el: HtmlElement) =>
      !known.has(cls) ||
      (bemExceptions[cls]?.parents.some((p) => parentBlocks(el).includes(p)) ?? false);

    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        const tokens = classTokens(el);
        for (const { item: cls, location } of tokens) {
          if (!cls.startsWith("usa-") || skip(cls, el)) continue;
          const docs = componentForBlock(blockOf(cls)) ?? {};
          const [base, modifier] = cls.split(/--(.*)/s);

          if (
            modifier !== undefined &&
            known.has(base) &&
            !tokens.some((t) => t.item === base) &&
            !isSharedStateModifier(cls, tokens)
          ) {
            const others = tokens.map((t) => t.item).filter((t) => t !== cls);
            this.report(
              el,
              `"${cls}" is a modifier of "${base}", which must be on the same element.`,
              location,
              {
                ...docs,
                cls,
                parents: parentBlocks(el),
                expected: `class="${[...others, base, cls].join(" ")}"`,
              },
            );
          }

          // The element class on this node reports the missing block; repeating it for its modifier adds nothing.
          const modifierOfPresentElement =
            modifier !== undefined && tokens.some((t) => t.item === base);
          const element = base.includes("__") && !modifierOfPresentElement ? base : null;
          const block = blockOf(cls);
          if (!element || !known.has(block) || el.parent?.closest(`.${block}`)) continue;
          const atRoot = this.options.fragment && blockMayBeAbove(el, block);
          const tag = el.tagName;
          const wrapper = WRAPPER_TAGS[tag] ?? "div";
          this.report(
            el,
            `"${element}" must be inside an element with class "${block}".`,
            location,
            {
              ...docs,
              cls,
              parents: parentBlocks(el),
              expected: `<${wrapper} class="${block}">…<${tag} class="${element}">…</${tag}>…</${wrapper}>`,
              ...(atRoot ? { severity: "warning" as const } : {}),
            },
          );
        }
      }
    });
  }
}
