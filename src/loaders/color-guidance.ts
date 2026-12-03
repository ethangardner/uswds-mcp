import { readFile } from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import { COLOR_GUIDANCE_DIR, INCLUDES_DIR } from "../config.js";
import { FENCED_CODE, parseFrontMatter, stripLiquid } from "../lib/frontmatter.js";
import type { ColorGuidance } from "../types.js";

interface ColorGuidanceFrontMatter {
  title?: string;
  lead?: string;
  permalink?: string;
  layout?: string;
  type?: string;
  subnav?: Array<{ href?: string }>;
}

const BLOCK_TAG = /\{%-?\s*(for|endfor|capture|endcapture)\b[^%]*%\}/g;
const INCLUDE_TAG = /\{%-?\s*include\s+(\S+)([^%]*?)-?%\}/g;
const CODE_PLACEHOLDER = /\uE000(\d+)\uE000/g;
const TOKEN_LINK = /<a\b[^>]*\bclass="token"[^>]*>([^<]*)<\/a>/gi;

/** Left where a loop over the site's token data was: `get_design_tokens` serves that data. */
const TOKEN_DATA_POINTER = "Token data: use `get_design_tokens` with category `color`.";

/** Left where a page prints a block it captured, such as a figure built from swatches. */
const RENDERED_EXAMPLE_NOTE = "(Rendered example omitted.)";

/**
 * Read a file from `_includes`, or warn and return nothing when it's missing or the name points
 * outside `_includes`, so a page keeps its prose when one include can't be used.
 */
async function readInclude(name: string): Promise<string> {
  const filePath = path.resolve(INCLUDES_DIR, name);
  try {
    if (!filePath.startsWith(INCLUDES_DIR + path.sep)) throw new Error("outside _includes");
    return await readFile(filePath, "utf8");
  } catch (err) {
    process.stderr.write(`Warning: dropping color guidance include ${name} (${String(err)})\n`);
    return "";
  }
}

/**
 * Replace each `{% include file key="value" %}` with the file from `_includes`, filling in its
 * `{{ include.key }}` references. An include that can't be read leaves nothing. Includes inside an
 * included file aren't followed; none of the color pages' includes nest prose.
 */
async function inlineIncludes(text: string): Promise<string> {
  const names = new Set([...text.matchAll(INCLUDE_TAG)].map(([, name]) => name));
  const files = new Map(
    await Promise.all([...names].map(async (name) => [name, await readInclude(name)] as const)),
  );
  return text.replace(INCLUDE_TAG, (_tag, name: string, args: string) => {
    const params = new Map(
      [...args.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
    );
    return files
      .get(name)!
      .replace(/\{\{\s*include\.(\w+)\s*\}\}/g, (_ref, key: string) => params.get(key) ?? "");
  });
}

/**
 * Replace each line that only prints a captured block, like `{{ gray-grade }}`, with
 * `RENDERED_EXAMPLE_NOTE`, so the prose that introduces the block isn't left pointing at nothing.
 */
function markPrintedCaptures(text: string): string {
  const captured = new Set(
    [...text.matchAll(/\{%-?\s*capture\s+([\w-]+)/g)].map(([, name]) => name),
  );
  return text.replace(/^[ \t]*\{\{\s*([\w-]+)\s*\}\}[ \t]*$/gm, (line, name: string) =>
    captured.has(name) ? RENDERED_EXAMPLE_NOTE : line,
  );
}

/**
 * Remove every `{% for %}...{% endfor %}` and `{% capture %}...{% endcapture %}` block, nested
 * ones included. The pages loop over `_data` to render swatch tables; the rows are token data
 * that `get_design_tokens` serves, so each top-level loop leaves `TOKEN_DATA_POINTER` instead. A
 * capture renders nothing where it's defined, so it leaves nothing.
 *
 * Unpaired tags remove nothing: a stray closing tag is skipped, and an unclosed opening tag keeps
 * the rest of the page, so a malformed page leaks a block body rather than losing its prose.
 * `stripLiquid` removes the leftover tags.
 */
function removeLiquidBlocks(text: string): string {
  let depth = 0;
  let blockStart = 0;
  let opener = "";
  let keepFrom = 0;
  let result = "";
  for (const tag of text.matchAll(BLOCK_TAG)) {
    if (!tag[1].startsWith("end")) {
      if (depth === 0) [blockStart, opener] = [tag.index, tag[1]];
      depth += 1;
      continue;
    }
    if (depth === 0) continue;
    depth -= 1;
    if (depth > 0) continue;
    result += text.slice(keepFrom, blockStart);
    if (opener === "for") result += `\n\n${TOKEN_DATA_POINTER}\n\n`;
    keepFrom = tag.index + tag[0].length;
  }
  return result + text.slice(keepFrom);
}

/** One table cell as Markdown table text: tags dropped, on one line, with its pipes escaped. */
function cellText(html: string): string {
  return stripLiquid(html.replace(/<br\s*\/?>/gi, " "))
    .replace(/\s+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

/**
 * Rebuild a table as a Markdown table. When a loop rendered some of its rows, the token-data
 * pointer follows the table, or replaces it when no non-empty body row is left.
 */
function tableToMarkdown(tableHtml: string): string {
  const rows = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
    [...row[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) => cellText(cell[1])),
  );
  const [header, ...body] = rows;
  const dataRows = body.filter((cells) => cells.some(Boolean));
  const pointer = tableHtml.includes(TOKEN_DATA_POINTER) ? TOKEN_DATA_POINTER : "";
  if (dataRows.length === 0) return pointer;

  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const table = [line(header), line(header.map(() => "---")), ...dataRows.map(line)].join("\n");
  return pointer ? `${table}\n\n${pointer}` : table;
}

/**
 * Turn a page's Liquid and HTML into the Markdown an agent reads. Fenced code is set aside first
 * and put back last, so the HTML and Liquid in code examples survive the tag stripping. That
 * happens twice: before inlining includes, so a code example's include tag stays as written, and
 * after, for the code examples the included files bring.
 */
async function cleanPageBody(content: string): Promise<string> {
  const code: string[] = [];
  const setAsideCode = (text: string) =>
    text.replace(FENCED_CODE, (block) => `\uE000${code.push(block) - 1}\uE000`);
  const text = setAsideCode(await inlineIncludes(setAsideCode(content)))
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(TOKEN_LINK, "{$1}");
  const withTables = removeLiquidBlocks(markPrintedCaptures(text)).replace(
    /<table\b[^>]*>[\s\S]*?<\/table>/gi,
    (table) => `\n\n${tableToMarkdown(table)}\n\n`,
  );
  return stripLiquid(withTables)
    .replace(/^[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(CODE_PLACEHOLDER, (_placeholder, i: string) => code[Number(i)]);
}

/**
 * List the guidance pages a landing page links to, for a page whose only content is its subnav.
 *
 * @returns The list, or nothing when the subnav links to no color guidance page.
 */
function subnavPageList(subnav: ColorGuidanceFrontMatter["subnav"] = []): string {
  const slugs = subnav
    .map(({ href }) => href?.match(/^\/design-tokens\/color\/([^/]+)\/$/)?.[1])
    .filter(Boolean);
  if (slugs.length === 0) return "";
  const list = slugs.map((slug) => `\`${slug}\``).join(", ");
  return `Color guidance pages: ${list}. Get one with \`get_color_guidance\`.`;
}

/**
 * Load one file as a color guidance page.
 *
 * @returns The page, or undefined when the file isn't a docs page with a title and permalink, or
 *   its front matter won't parse (after a warning).
 */
async function loadPage(filePath: string): Promise<ColorGuidance | undefined> {
  let data: ColorGuidanceFrontMatter;
  let content: string;
  try {
    ({ data, content } = await parseFrontMatter<ColorGuidanceFrontMatter>(filePath));
  } catch (err) {
    process.stderr.write(
      `Warning: skipping color guidance file with invalid front matter: ${filePath} (${String(err)})\n`,
    );
    return undefined;
  }

  if (data.layout !== "styleguide" || data.type !== "docs" || !data.title || !data.permalink) {
    return undefined;
  }

  return {
    slug: path.basename(filePath, path.extname(filePath)),
    title: data.title,
    lead: data.lead ?? "",
    permalink: data.permalink,
    body: (await cleanPageBody(content)) || subnavPageList(data.subnav),
  };
}

/** Load the six color design-token guidance pages, keyed by their filename slug. */
export async function loadColorGuidance(): Promise<Map<string, ColorGuidance>> {
  const files = await glob(`${COLOR_GUIDANCE_DIR}/*.md`, { nodir: true });
  const loaded = await Promise.all(files.map(loadPage));
  return new Map(
    loaded.filter((page): page is ColorGuidance => !!page).map((page) => [page.slug, page]),
  );
}
