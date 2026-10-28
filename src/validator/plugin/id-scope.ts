import type { DOMTree, HtmlElement } from "html-validate";

/**
 * Where ids resolve. Ids don't cross shadow roots, so the web components conversion will add a
 * shadow-root scope; rules only ever ask a scope, never the document directly.
 */
export interface IdScope {
  resolve(id: string): HtmlElement | null;
  /** Every id defined in this scope. */
  ids(): string[];
}

/**
 * The nearest declarative shadow-root `<template>` ancestor, or null for the document itself. A
 * plain `<template>` is inert but its content is cloned into the document, so its references
 * resolve against the document.
 */
function scopeRoot(el: HtmlElement): HtmlElement | null {
  for (let node = el.parent; node; node = node.parent) {
    if (node.tagName === "template" && node.hasAttribute("shadowrootmode")) return node;
  }
  return null;
}

/**
 * Ids in a document. Each `<template shadowrootmode>` is its own closed scope. `no-dup-id` groups
 * every `<template>` separately, so a duplicate id in a plain template isn't reported there.
 */
export class DocumentScope implements IdScope {
  private constructor(private readonly byId: Map<string, HtmlElement>) {}

  /** One scope per root (the document, and each `<template>`), looked up by element. */
  static forDocument(document: DOMTree): (el: HtmlElement) => IdScope {
    const byRoot = new Map<HtmlElement | null, Map<string, HtmlElement>>();
    for (const el of document.querySelectorAll("[id]")) {
      const id = el.getAttributeValue("id");
      if (!id) continue;
      const root = scopeRoot(el);
      if (!byRoot.has(root)) byRoot.set(root, new Map());
      if (!byRoot.get(root)!.has(id)) byRoot.get(root)!.set(id, el);
    }
    return (el) => new DocumentScope(byRoot.get(scopeRoot(el)) ?? new Map());
  }

  ids(): string[] {
    return [...this.byId.keys()];
  }

  resolve(id: string): HtmlElement | null {
    return this.byId.get(id) ?? null;
  }
}
