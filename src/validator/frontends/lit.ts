import { DynamicValue, type AttributeData, type Source } from "html-validate";
import { PLACEHOLDER } from "../plugin/dynamic.js";

type Node = { type: string; start: number; end: number; [key: string]: unknown };

/** Modules that export Lit's `html` tag, including the static-html variants. */
const LIT_MODULES = new Set([
  "lit",
  "lit/html.js",
  "lit/static-html.js",
  "lit-html",
  "lit-html/lit-html.js",
  "lit-html/static.js",
  "lit-element",
  "lit-element/lit-element.js",
]);

/** Matches an unfinished tag name at the end of template text: `<`, `</`, `<h`, `</my-`. */
const OPEN_TAG_NAME = /<(\/?[\w-]*)$/;

/**
 * Thrown by {@link litSources} when the file isn't parseable JS/TS/JSX, with the position Babel
 * reported.
 */
export class LitParseError extends Error {
  constructor(
    message: string,
    readonly line: number,
    readonly column: number,
  ) {
    super(message);
  }
}

function* walk(node: unknown): Generator<Node> {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) yield* walk(child);
    return;
  }
  const n = node as Node;
  if (typeof n.type === "string") yield n;
  for (const [key, value] of Object.entries(n)) {
    if (key !== "loc" && key !== "extra") yield* walk(value);
  }
}

/**
 * Local names through which Lit's `html` is reachable: `html` bindings (`import { html as h }`)
 * and namespace imports (`import * as lit`, used as `lit.html\`\``).
 */
function litHtmlNames(ast: unknown): { tags: Set<string>; namespaces: Set<string> } {
  const tags = new Set<string>();
  const namespaces = new Set<string>();
  for (const node of walk(ast)) {
    if (node.type !== "ImportDeclaration") continue;
    if (!LIT_MODULES.has((node.source as { value: string }).value)) continue;
    for (const spec of node.specifiers as Node[]) {
      const imported = spec.imported as { name?: string } | undefined;
      const local = (spec.local as { name: string }).name;
      if (spec.type === "ImportSpecifier" && imported?.name === "html") tags.add(local);
      if (spec.type === "ImportNamespaceSpecifier") namespaces.add(local);
    }
  }
  return { tags, namespaces };
}

/** Whether a template's tag expression is Lit's `html` (`html` or `ns.html`). */
function isLitTag(tag: Node, { tags, namespaces }: ReturnType<typeof litHtmlNames>): boolean {
  if (tag.type === "Identifier") return tags.has(tag.name as string);
  if (tag.type !== "MemberExpression" || tag.computed) return false;
  const object = tag.object as Node;
  const property = tag.property as Node;
  return (
    object.type === "Identifier" &&
    namespaces.has(object.name as string) &&
    property.name === "html"
  );
}

/**
 * Parses without JSX first: with it on, TypeScript's `<T>expr` casts and `<T,>() => {}` generics
 * in `.ts` files don't parse. Falls back to JSX for `.jsx`/`.tsx` content, and reports the first
 * attempt's error when neither parses.
 */
async function parseScript(source: string): Promise<unknown> {
  const { parse } = await import("@babel/parser");
  const options = { sourceType: "unambiguous", errorRecovery: true } as const;
  try {
    return parse(source, { ...options, plugins: ["typescript", "decorators"] });
  } catch (first) {
    try {
      return parse(source, { ...options, plugins: ["typescript", "jsx", "decorators"] });
    } catch {
      const { loc, message } = first as { loc?: { line: number; column: number }; message: string };
      throw new LitParseError(message, loc?.line ?? 1, (loc?.column ?? 0) + 1);
    }
  }
}

/**
 * Lit binding syntax, applied after parsing: `.prop=${}` and `@event=${}` aren't HTML attributes
 * and are dropped; `?attr=${}` becomes a valueless boolean `attr`; any other value containing an expression
 * becomes a DynamicValue that rules skip. A `class` mixing static and dynamic tokens stays a
 * string, so its static tokens are still checked (rules skip the dynamic tokens).
 */
function* processAttribute(attr: AttributeData): Iterable<AttributeData> {
  const { key, value } = attr;
  if (key.startsWith(".") || key.startsWith("@")) return;
  if (key.startsWith("?")) {
    // Whether it's set is decided at runtime; checked as present, the way it renders when true.
    yield { ...attr, key: key.slice(1), value: null };
    return;
  }
  const dynamic = typeof value === "string" && value.includes(PLACEHOLDER);
  const partialClass =
    key === "class" && dynamic && value.replaceAll(PLACEHOLDER, "").trim() !== "";
  yield dynamic && !partialClass ? { ...attr, value: new DynamicValue(value) } : attr;
}

/** 1-based line and column of `offset` in `text`. */
function positionAt(text: string, offset: number) {
  const before = text.slice(0, offset);
  return { line: before.split("\n").length, column: offset - before.lastIndexOf("\n") };
}

/**
 * One html-validate Source per Lit `html` tagged template in a JS/TS file, nested templates
 * included (each is its own fragment).
 *
 * Each `${…}` becomes placeholders of the same length (newlines kept), so offsets inside the
 * template equal offsets in the file and messages land on the right line and column without a
 * source map (ADR 0001). `@babel/parser` is loaded on first use, so HTML-only validation and MCP
 * startup never pay for it.
 *
 * @param source - The file's text.
 * @param filename - Reported as the Source filename.
 * @throws {LitParseError} When the file isn't parseable; callers report it as a diagnostic.
 */
export async function litSources(source: string, filename: string): Promise<Source[]> {
  const ast = await parseScript(source);
  const names = litHtmlNames(ast);
  const sources: Source[] = [];
  for (const node of walk(ast)) {
    if (node.type !== "TaggedTemplateExpression" || !isLitTag(node.tag as Node, names)) continue;
    const quasis = (node.quasi as { quasis: Node[] }).quasis;
    let data = "";
    for (const [i, q] of quasis.entries()) {
      data += source.slice(q.start, q.end);
      const next = quasis[i + 1];
      if (!next) continue;
      // An expression that names the tag (`<${tag}>`, `<h${level}>`) makes the element
      // unknowable and unparseable. Turning its `<` into text drops the element, keeps offsets,
      // and still validates its siblings and (outside the tag itself) its children.
      data = data.replace(OPEN_TAG_NAME, `${PLACEHOLDER}$1`);
      data += source.slice(q.end, next.start).replace(/[^\n]/g, PLACEHOLDER);
    }
    const offset = quasis[0].start;
    sources.push({
      data,
      filename,
      offset,
      ...positionAt(source, offset),
      originalData: source,
      hooks: { processAttribute },
    });
  }
  return sources;
}
