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

function cleanPageBody(content: string): string {
  return stripLiquid(content.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ""));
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
