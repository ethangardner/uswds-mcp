import type { HtmlElement } from "html-validate";
import { loadSpecs } from "../specs/index.js";
import type { ComponentSpec, Part } from "../specs/schema.js";
import type { UswdsContext } from "./context.js";
import { classTokens } from "./rules/bem-structure.js";

export interface PartMatch {
  spec: ComponentSpec;
  name: string;
  part: Part;
}

let index: Map<string, PartMatch[]> | undefined;

/**
 * The spec parts an element is, by its classes. A part is skipped when the element also has a
 * class in that part's `composedBy`: another component reuses it and its own spec applies.
 */
export function partsOf(el: HtmlElement): PartMatch[] {
  if (!index) {
    index = new Map();
    for (const spec of loadSpecs()) {
      for (const [name, part] of Object.entries(spec.parts)) {
        index.set(part.class, [...(index.get(part.class) ?? []), { spec, name, part }]);
      }
    }
  }
  const classes = classTokens(el).map((t) => t.item);
  return classes
    .flatMap((c) => index!.get(c) ?? [])
    .filter((m) => !m.part.composedBy?.some((c) => classes.includes(c)));
}

/** Report context identifying a part: component, part, docs, and the spec's primary source. */
export function partContext({ spec, name }: PartMatch): UswdsContext {
  return {
    component: spec.component,
    part: name,
    docsUrl: `https://designsystem.digital.gov${spec.docs}`,
    source: spec.sources[0],
  };
}
