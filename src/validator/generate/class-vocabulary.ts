import type { BemException } from "../plugin/rules/bem-structure.js";

export interface BlockVocabulary {
  elements: string[];
  modifiers: string[];
  /** Modifiers of an element, e.g. `usa-card__media--exdent` → `{ media: ["exdent"] }`. */
  elementModifiers: Record<string, string[]>;
  sources: Array<"css" | "golden" | "scss">;
}

export interface ClassVocabulary {
  blocks: Record<string, BlockVocabulary>;
  /** Every known `usa-*` class, sorted. */
  all: string[];
  /** Where each class in `all` was found. */
  sources: Record<string, BlockVocabulary["sources"]>;
  /** Selectors that can't be resolved statically, for a human to check. */
  unresolved: Array<{ file: string; line: number; selector: string }>;
  /**
   * Every non-`usa-*` class in the published compiled CSS, sorted, with responsive and state
   * prefixes (`tablet:`, `hover:`). Mostly utilities, plus a few JS state classes (`is-*`).
   */
  utilities: string[];
  /** The npm package the compiled CSS came from. */
  utilitySource?: { package: string; version: string; integrity: string };
  /** Classes golden renders use against BEM structure, with the parent blocks and golden ids that show it. */
  bemExceptions?: Record<string, BemException>;
}

type Source = BlockVocabulary["sources"][number];

/** Blank out comments and keep newlines, so line numbers survive. Strings are left intact. */
function stripComments(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      const end = text.indexOf(c, i + 1);
      const stop = end === -1 ? text.length : end + 1;
      out += text.slice(i, stop);
      i = stop - 1;
    } else if (c === "/" && (text[i + 1] === "*" || text[i + 1] === "/")) {
      const end = text[i + 1] === "*" ? text.indexOf("*/", i + 2) + 2 : text.indexOf("\n", i);
      const stop = end < i ? text.length : end;
      out += text.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop - 1;
    } else {
      out += c;
    }
  }
  return out;
}

/** Split on commas outside parentheses and brackets, e.g. not inside `:not(a, b)`. */
function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const c of selector) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += c;
    }
  }
  return [...parts, current.trim()].filter(Boolean);
}

/**
 * Walk every rule-block selector in a SCSS file. `visit` gets the selector, its line, and its
 * parent selectors (`[]` at the root, `null` inside `@mixin`/`@function`, where `&` can't be
 * known), and returns this block's resolved selectors for its children. Other at-rules
 * (`@media`, `@include`, `@each`, …) are transparent.
 *
 * An interpolation (`#{`) with no closing `}` ends the walk; `onMalformed` gets its line and the
 * text from the opener to the end of the file.
 */
export function walkSelectors(
  text: string,
  visit: (selector: string, line: number, parents: string[] | null) => string[] | null,
  onMalformed: (line: number, rest: string) => void,
) {
  const src = stripComments(text);
  const stack: Array<string[] | null> = [];
  let buf = "";
  let bufLine = 1;
  let line = 1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "#" && src[i + 1] === "{") {
      const end = src.indexOf("}", i);
      if (end === -1) {
        onMalformed(line, src.slice(i).split("\n")[0].trim());
        return;
      }
      buf += src.slice(i, end + 1);
      i = end;
      continue;
    }
    if (c === "{") {
      const selector = buf.trim().replace(/\s+/g, " ");
      const parents = stack.length ? stack[stack.length - 1] : [];
      buf = "";
      if (!selector.startsWith("@")) stack.push(visit(selector, bufLine, parents));
      else stack.push(/^@(mixin|function)\b/.test(selector) ? null : parents);
      continue;
    }
    if (c === "}") stack.pop();
    if (c === "}" || c === ";") {
      buf = "";
    } else {
      if (!buf.trim() && c.trim()) bufLine = line;
      buf += c;
    }
    if (c === "\n") line++;
  }
}

/** A class token built with interpolation: `.usa-alert--#{$name}`, `.#{$ns}row`. */
const INTERPOLATED_CLASS = /\.usa-[\w-]*#\{|\.#\{/;
/** Parts that could name a usa-* class, so unresolved ones are worth listing. */
const MAY_NAME_CLASS = /usa-|&[_-]|\.#\{/;
/** A concrete `usa-*` class; a token that continues into `#{…}` is captured and skipped. */
const CLASS_TOKEN = /\.(usa-[a-z0-9_-]+)(#\{)?/g;

/** Resolve one selector-list part against its parents, or `null` when `&` has no known parent. */
function resolvePart(part: string, parents: string[] | null): string[] | null {
  if (!part.includes("&")) return parents?.length ? parents.map((p) => `${p} ${part}`) : [part];
  return parents?.length ? parents.map((p) => part.replaceAll("&", p)) : null;
}

function scssClasses(
  file: string,
  text: string,
  onClass: (c: string) => void,
  unresolved: ClassVocabulary["unresolved"],
) {
  walkSelectors(
    text,
    (selector, line, parents) => {
      const resolved: string[] = [];
      for (const part of splitSelectorList(selector)) {
        const full = resolvePart(part, parents);
        // Only `&__x` / `&-x` builds a class from an unknown parent; `&.usa-focus` names it.
        const orphan = !full && /&[_-]/.test(part);
        // A nested `&__x` inherits the interpolation from its parent, so test the resolved selector.
        const buildsClass = part.includes("#{") || part.includes("&");
        const interpolated = buildsClass && full?.some((s) => INTERPOLATED_CLASS.test(s));
        if ((orphan || interpolated) && MAY_NAME_CLASS.test(part)) {
          unresolved.push({ file, line, selector: part });
        }
        for (const s of full ?? [part]) {
          for (const m of s.matchAll(CLASS_TOKEN)) if (!m[2]) onClass(m[1]);
        }
        if (full) resolved.push(...full);
      }
      return resolved.length ? resolved : null;
    },
    (line, rest) => unresolved.push({ file, line, selector: rest }),
  );
}

/**
 * Every class named in a compiled CSS file's selectors, unescaped (`tablet\\:grid-col-6` →
 * `tablet:grid-col-6`) and sorted. Declarations, strings, and attribute selectors
 * (`[href$=".pdf"]`) are skipped, so file extensions and values aren't mistaken for classes.
 */
export function extractCssClasses(css: string): string[] {
  const classes = new Set<string>();
  walkSelectors(
    css,
    (selector) => {
      const bare = selector.replace(/\[[^\]]*\]/g, "").replace(/"[^"]*"|'[^']*'/g, "");
      for (const m of bare.matchAll(/\.(-?[_a-zA-Z](?:[\w-]|\\.)*)/g)) {
        classes.add(m[1].replace(/\\(.)/g, "$1"));
      }
      return [];
    },
    // Compiled CSS has no Sass interpolation, so there is nothing malformed to report.
    () => {},
  );
  return [...classes].sort();
}

/**
 * Collect the `usa-*` class vocabulary from SCSS selectors and from class attributes in golden
 * renders, grouped by BEM block.
 *
 * `&` is resolved against parent selectors. A class built with `#{…}` interpolation, or a `&`
 * selector with no known parent (inside a mixin), is never guessed: it's listed in `unresolved`
 * with its file and line. Golden renders usually supply those classes concretely.
 *
 * @param input.scss - SCSS files with repo-relative paths.
 * @param input.html - Golden render markup.
 * @param input.css - Classes from the published compiled CSS ({@link extractCssClasses}). Its
 *   `usa-*` classes fill in what interpolated SCSS selectors hide; the rest become `utilities`.
 */
export function extractClassVocabulary(input: {
  scss: Array<{ file: string; text: string }>;
  html: string[];
  css?: string[];
}): ClassVocabulary {
  const sources = new Map<string, Set<Source>>();
  const add = (source: Source) => (cls: string) => {
    if (!sources.has(cls)) sources.set(cls, new Set());
    sources.get(cls)!.add(source);
  };
  const unresolved: ClassVocabulary["unresolved"] = [];
  for (const { file, text } of input.scss) scssClasses(file, text, add("scss"), unresolved);
  for (const html of input.html) {
    for (const m of html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      (m[1] ?? m[2])
        .split(/\s+/)
        .filter((t) => /^usa-[a-z0-9_-]+$/.test(t))
        .forEach(add("golden"));
    }
  }

  const css = input.css ?? [];
  css.filter((c) => c.startsWith("usa-")).forEach(add("css"));

  const blocks: Record<string, BlockVocabulary> = {};
  const all = [...sources.keys()].sort();
  for (const cls of all) {
    const [blockAndElement, modifier] = cls.split(/--(.*)/s);
    const [block, element] = blockAndElement.split(/__(.*)/s);
    const b = (blocks[block] ??= {
      elements: [],
      modifiers: [],
      elementModifiers: {},
      sources: [],
    });
    if (element && !b.elements.includes(element)) b.elements.push(element);
    if (modifier && !element && !b.modifiers.includes(modifier)) b.modifiers.push(modifier);
    if (modifier && element) (b.elementModifiers[element] ??= []).push(modifier);
    for (const s of sources.get(cls)!) if (!b.sources.includes(s)) b.sources.push(s);
  }
  for (const b of Object.values(blocks)) {
    b.elements.sort();
    b.modifiers.sort();
    b.sources.sort();
    for (const mods of Object.values(b.elementModifiers)) mods.sort();
  }
  const uniqueUnresolved = [...new Map(unresolved.map((u) => [JSON.stringify(u), u])).values()];
  uniqueUnresolved.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return {
    blocks,
    all,
    sources: Object.fromEntries(all.map((c) => [c, [...sources.get(c)!].sort()])),
    unresolved: uniqueUnresolved,
    utilities: css.filter((c) => !c.startsWith("usa-")).sort(),
  };
}
