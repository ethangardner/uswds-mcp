import { DynamicValue, type AttributeData, type Source } from "html-validate";
import { PLACEHOLDER } from "../plugin/dynamic.js";

type Node = { type: string; start: number; end: number; [key: string]: unknown };

const LIT_MODULES = new Set(["lit", "lit-html"]);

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

/** Local names bound to `html` imported from lit or lit-html (`import { html as h }`). */
function litHtmlNames(ast: unknown): Set<string> {
  const names = new Set<string>();
  for (const node of walk(ast)) {
    if (node.type !== "ImportDeclaration") continue;
    if (!LIT_MODULES.has((node.source as { value: string }).value)) continue;
    for (const spec of node.specifiers as Node[]) {
      const imported = spec.imported as { name?: string } | undefined;
      if (spec.type === "ImportSpecifier" && imported?.name === "html") {
        names.add((spec.local as { name: string }).name);
      }
    }
  }
  return names;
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
 */
export async function litSources(source: string, filename: string): Promise<Source[]> {
  const { parse } = await import("@babel/parser");
  const ast = parse(source, {
    sourceType: "unambiguous",
    plugins: ["typescript", "decorators"],
    errorRecovery: true,
  });
  const tags = litHtmlNames(ast);
  const sources: Source[] = [];
  for (const node of walk(ast)) {
    const tag = node.tag as Node & { name?: string };
    if (
      node.type !== "TaggedTemplateExpression" ||
      tag.type !== "Identifier" ||
      !tags.has(tag.name!)
    ) {
      continue;
    }
    const quasis = (node.quasi as { quasis: Node[] }).quasis;
    let data = "";
    for (const [i, q] of quasis.entries()) {
      data += source.slice(q.start, q.end);
      const next = quasis[i + 1];
      if (next) data += source.slice(q.end, next.start).replace(/[^\n]/g, PLACEHOLDER);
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
