import type { DOMTree, HtmlElement } from "html-validate";

/**
 * Where ids resolve. Ids don't cross shadow roots, so the web components conversion will add a
 * shadow-root scope; rules only ever ask a scope, never the document directly.
 */
export interface IdScope {
  resolve(id: string): HtmlElement | null;
}

/** The nearest `<template>` ancestor, or null for the document itself. */
const scopeRoot = (el: HtmlElement): HtmlElement | null => el.parent?.closest("template") ?? null;

/**
 * Ids in a document. Each `<template>`, including `<template shadowrootmode>`, is its own scope,
 * as html-validate's `no-dup-id` treats it.
 */
export class DocumentScope implements IdScope {
  private constructor(private readonly ids: Map<string, HtmlElement>) {}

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

  resolve(id: string): HtmlElement | null {
    return this.ids.get(id) ?? null;
  }
}
