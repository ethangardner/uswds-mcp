import path from "node:path";
import { glob } from "glob";
import { parseFrontMatter } from "../lib/frontmatter.js";
import { stripLiquid } from "../lib/frontmatter.js";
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

function permalinkToSlug(permalink: string): string {
  return permalink.replace(/^\/|\/$/g, "").replace(/\//g, "-");
}

export async function loadPatterns(): Promise<Map<string, Pattern>> {
  const files = await glob(`${PATTERNS_DIR}/**/*.md`, { nodir: true });
  const patterns = new Map<string, Pattern>();

  await Promise.all(
    files.map(async (filePath) => {
      const basename = path.basename(filePath, ".md");
      if (basename === "overview" || basename === "introduction") return;

      let data: PatternFrontMatter;
      let content: string;
      try {
        ({ data, content } = await parseFrontMatter<PatternFrontMatter>(filePath));
      } catch (err) {
        process.stderr.write(
          `Warning: skipping pattern file with invalid front matter: ${filePath} (${String(err)})\n`,
        );
        return;
      }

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
