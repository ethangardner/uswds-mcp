import path from "node:path";
import { glob } from "glob";
import { stripLiquid, tryParseFrontMatter } from "../lib/frontmatter.js";
import { parseGuidance } from "../lib/parse-guidance.js";
import { PATTERNS_DIR } from "../config.js";
import type { Pattern } from "../types.js";

interface PatternFrontMatter {
  title?: string;
  story?: string;
  lead?: string;
  permalink?: string;
  layout?: string;
  category?: string;
  "sub-category"?: string;
}

/**
 * A pattern's slug from its permalink, e.g. `/patterns/create-a-user-profile/` becomes
 * `patterns-create-a-user-profile`. Lowercase, because `get_pattern` lowercases the slug it's sent.
 */
function permalinkToSlug(permalink: string): string {
  return permalink
    .replace(/^\/|\/$/g, "")
    .replace(/\//g, "-")
    .toLowerCase();
}

export async function loadPatterns(): Promise<Map<string, Pattern>> {
  const files = await glob(`${PATTERNS_DIR}/**/*.md`, { nodir: true });
  const patterns = new Map<string, Pattern>();

  await Promise.all(
    files.map(async (filePath) => {
      const basename = path.basename(filePath, ".md");
      if (basename === "overview" || basename === "introduction") return;

      const parsed = await tryParseFrontMatter<PatternFrontMatter>(filePath, "pattern");
      if (!parsed) return;
      const { data, content } = parsed;

      if (data.layout !== "pattern") return;
      if (!data.title || !data.permalink) return;

      const slug = permalinkToSlug(data.permalink);
      const { dos, donts, conditionalGuidance } = parseGuidance(content);
      const body = stripLiquid(content);

      const pattern: Pattern = {
        slug,
        title: data.title,
        story: data.story,
        lead: data.lead ?? "",
        permalink: data.permalink,
        category: data.category ?? "Patterns",
        subCategory: data["sub-category"],
        dos,
        donts,
        conditionalGuidance,
        body,
      };

      patterns.set(slug, pattern);
    }),
  );

  return patterns;
}
