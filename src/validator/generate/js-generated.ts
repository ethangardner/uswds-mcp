import { parse } from "@babel/parser";

export interface JsGenerated {
  /** Classes USWDS JavaScript creates or toggles that no golden render authors. */
  classes: Record<string, { package: string; source: string }>;
  /** Expressions next to a `usa-` class that couldn't be resolved statically, for review. */
  unresolved: Array<{ source: string; expression: string }>;
  /** Each package's default golden render: the source markup to write instead. */
  examples: Record<string, string>;
}

// Babel's AST, walked generically: only the node shapes below are read.
type Node = { type: string; loc?: { start: { line: number } }; [key: string]: unknown };

/** Stands in for an unresolvable expression inside a resolved string. */
const UNKNOWN = "\uE000";
/**
 * A whole `usa-*` token: not part of a longer token, not touching an unknown expression, and not
 * a `.usa-*` selector. JS that only queries a class doesn't create it (`.usa-language` is
 * authored), so selector-only references don't count.
 */
const CLASS_TOKEN = /(?<![a-z0-9_.-])usa-[a-z0-9_-]+(?![a-z0-9_\-\uE000])/g;
const EXAMPLE_LINES = 25;

function* walk(node: unknown): Generator<Node> {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) yield* walk(child);
    return;
  }
  const n = node as Node;
  if (typeof n.type === "string") yield n;
  for (const [key, value] of Object.entries(n)) {
    if (key !== "loc" && key !== "start" && key !== "end") yield* walk(value);
  }
}

/** Resolve string-valued expressions; unknown sub-expressions become {@link UNKNOWN}. */
function resolver(consts: Map<string, string>) {
  const resolve = (node: Node): string => {
    switch (node.type) {
      case "StringLiteral":
        return node.value as string;
      case "TemplateLiteral": {
        const quasis = node.quasis as Array<{ value: { cooked: string } }>;
        const exprs = node.expressions as Node[];
        return quasis.map((q, i) => q.value.cooked + (exprs[i] ? resolve(exprs[i]) : "")).join("");
      }
      case "BinaryExpression":
        return node.operator === "+"
          ? resolve(node.left as Node) + resolve(node.right as Node)
          : UNKNOWN;
      case "Identifier":
        return consts.get(node.name as string) ?? UNKNOWN;
      default:
        return UNKNOWN;
    }
  };
  return resolve;
}

/** `const` string constants, including `{ prefix: PREFIX } = require(".../config")`. */
function collectConstants(ast: unknown): Map<string, string> {
  const consts = new Map<string, string>();
  const resolve = resolver(consts);
  const declarators = [...walk(ast)].filter((n) => n.type === "VariableDeclarator");
  for (const d of declarators) {
    const id = d.id as Node;
    const init = d.init as Node | null;
    if (id.type === "ObjectPattern" && init?.type === "CallExpression") {
      const arg = (init.arguments as Node[])[0];
      if (arg?.type !== "StringLiteral" || !String(arg.value).endsWith("/config")) continue;
      for (const p of id.properties as Node[]) {
        const key = (p.key as Node)?.name;
        const value = p.value as Node;
        if (key === "prefix" && value?.type === "Identifier")
          consts.set(value.name as string, "usa");
      }
    } else if (id.type === "Identifier" && init) {
      const value = resolve(init);
      if (!value.includes(UNKNOWN)) consts.set(id.name as string, value);
    }
  }
  return consts;
}

/**
 * Find the classes USWDS JavaScript generates at runtime, from each package's `src/index.js`.
 *
 * Every string and template literal is resolved against the file's string constants (chains
 * like `` `${COMBO_BOX_CLASS}__input` `` and `PREFIX` from uswds-core's config), and its whole
 * `usa-*` tokens are collected: class constants, selectors, and markup strings alike. Classes
 * any golden render authors are then removed, so a class USWDS writes in its templates is never
 * flagged; what remains is markup an author shouldn't write by hand.
 *
 * @param input.packages - Each package's `index.js`, with its repo-relative path.
 * @param input.authored - Every class that appears in a golden render.
 * @param input.examples - Default golden render per package, trimmed into `examples`.
 */
export function extractJsGenerated(input: {
  packages: Array<{ name: string; file: string; text: string }>;
  authored: Set<string>;
  examples: Record<string, string>;
}): JsGenerated {
  const classes: JsGenerated["classes"] = {};
  const unresolved: JsGenerated["unresolved"] = [];
  for (const pkg of input.packages) {
    const ast = parse(pkg.text, { sourceType: "unambiguous" });
    const resolve = resolver(collectConstants(ast));
    for (const node of walk(ast)) {
      const concat = node.type === "BinaryExpression" && node.operator === "+";
      if (node.type !== "StringLiteral" && node.type !== "TemplateLiteral" && !concat) continue;
      const text = resolve(node);
      const source = `${pkg.file}:${node.loc!.start.line}`;
      for (const [cls] of text.matchAll(CLASS_TOKEN)) {
        if (!input.authored.has(cls) && !classes[cls]) classes[cls] = { package: pkg.name, source };
      }
      if (node.type === "TemplateLiteral" && /usa-[a-z0-9_-]*\uE000/.test(text)) {
        const exprs = (node.expressions as Node[]).filter((e) => resolve(e).includes(UNKNOWN));
        for (const e of exprs)
          unresolved.push({
            source,
            expression: pkg.text.slice(e.start as number, e.end as number),
          });
      }
    }
  }
  const examples = Object.fromEntries(
    Object.entries(input.examples).map(([name, html]) => {
      const lines = html.trimEnd().split("\n");
      return [
        name,
        lines.length > EXAMPLE_LINES
          ? [...lines.slice(0, EXAMPLE_LINES), "…"].join("\n")
          : lines.join("\n"),
      ];
    }),
  );
  return {
    classes: Object.fromEntries(
      Object.keys(classes)
        .sort()
        .map((c) => [c, classes[c]]),
    ),
    unresolved,
    examples,
  };
}
