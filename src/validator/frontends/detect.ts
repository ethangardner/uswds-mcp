import type { Format } from "../report.js";

const HTML_EXTENSIONS = /\.html?$/i;
const SCRIPT_EXTENSIONS = /\.(ts|js|mjs|cjs|mts|cts)$/i;
const LIT_IMPORT = /\bfrom\s*["']lit(?:-html)?["']/;
const HTML_TAG = /\bhtml\s*`/;

/**
 * Pick the frontend for `format: "auto"`.
 *
 * `.html`/`.htm` is HTML. A JS/TS file is Lit: it's the only script frontend, and a file with no
 * Lit templates yields an empty report rather than its code parsed as markup. Without a known
 * extension (stdin, MCP input), content with both a lit/lit-html import and an html`` tag is
 * Lit, and plain markup is HTML. Anything else (one Lit signal without the other, an unknown
 * extension) is assumed to be HTML, and `assumed` is true so the report can say so.
 *
 * @param source - The input text.
 * @param filename - Its path, when there is one.
 */
export function detectFormat(
  source: string,
  filename?: string,
): { format: Format; assumed: boolean } {
  if (filename && HTML_EXTENSIONS.test(filename)) return { format: "html", assumed: false };
  if (filename && SCRIPT_EXTENSIONS.test(filename)) return { format: "lit", assumed: false };
  const [imports, tags] = [LIT_IMPORT.test(source), HTML_TAG.test(source)];
  if (imports && tags) return { format: "lit", assumed: false };
  return { format: "html", assumed: Boolean(filename) || imports || tags };
}
