import path from "node:path";
import { glob } from "glob";
import { COLOR_GUIDANCE_DIR } from "../config.js";
import { parseFrontMatter, stripLiquid } from "../lib/frontmatter.js";
import type { ColorGuidance } from "../types.js";

interface ColorGuidanceFrontMatter {
  title?: string;
  lead?: string;
  permalink?: string;
  layout?: string;
  type?: string;
}

const LOOP_TAG = /\{%-?\s*(for|endfor)\b[^%]*%\}/g;

/**
 * Remove every `{% for %}...{% endfor %}` block, nested loops included. The pages loop over
 * `_data` to render swatch tables; the rows are token data that `get_design_tokens` serves, and
 * what the loop leaves behind once Liquid is stripped is empty markup and stray captions.
 *
 * Unpaired tags remove nothing: a stray `{% endfor %}` is skipped, and an unclosed `{% for %}`
 * keeps the rest of the page, so a malformed page leaks a loop body rather than losing its prose.
 * `stripLiquid` removes the leftover tags.
 */
function removeLiquidLoops(text: string): string {
  let depth = 0;
  let blockStart = 0;
  let keepFrom = 0;
  let result = "";
  for (const tag of text.matchAll(LOOP_TAG)) {
    if (tag[1] === "for") {
      if (depth === 0) blockStart = tag.index;
      depth += 1;
      continue;
    }
    if (depth === 0) continue;
    depth -= 1;
    if (depth > 0) continue;
    result += text.slice(keepFrom, blockStart);
    keepFrom = tag.index + tag[0].length;
  }
  return result + text.slice(keepFrom);
}

function cellText(html: string): string {
  return stripLiquid(html.replace(/<br\s*\/?>/gi, " "))
    .replace(/\s+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

/** Rebuild a table as a Markdown table, or return nothing when it has no non-empty body row. */
function tableToMarkdown(tableHtml: string): string {
  const rows = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
    [...row[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) => cellText(cell[1])),
  );
  const [header, ...body] = rows;
  const dataRows = body.filter((cells) => cells.some(Boolean));
  if (!header || dataRows.length === 0) return "";

  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...dataRows.map(line)].join("\n");
}

function cleanPageBody(content: string): string {
  const withoutAssets = content.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const withTables = removeLiquidLoops(withoutAssets).replace(
    /<table\b[^>]*>[\s\S]*?<\/table>/gi,
    (table) => `\n\n${tableToMarkdown(table)}\n\n`,
  );
  return stripLiquid(withTables);
}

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
    body: cleanPageBody(content),
  };
}

/** Load the six color design-token guidance pages, keyed by their filename slug. */
export async function loadColorGuidance(): Promise<Map<string, ColorGuidance>> {
  const files = await glob(`${COLOR_GUIDANCE_DIR}/*.{md,html}`, { nodir: true });
  const loaded = await Promise.all(files.map(loadPage));
  return new Map(
    loaded.filter((page): page is ColorGuidance => !!page).map((page) => [page.slug, page]),
  );
}
