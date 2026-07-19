import path from "node:path";
import { glob } from "glob";
import { parseFrontMatter } from "../lib/frontmatter.js";
import { UTILITIES_DIR } from "../config.js";
import type { Utility, UtilityEntry } from "../types.js";

interface UtilityFrontMatter {
  title?: string;
  lead?: string;
  permalink?: string;
  type?: string;
  utilities?: UtilityEntry[];
}

export async function loadUtilities(): Promise<Map<string, Utility>> {
  const files = await glob(`${UTILITIES_DIR}/*.md`, { nodir: true });
  const utilities = new Map<string, Utility>();

  await Promise.all(
    files.map(async (filePath) => {
      const slug = path.basename(filePath, ".md");
      if (slug === "overview") return;

      let data: UtilityFrontMatter;
      try {
        ({ data } = await parseFrontMatter<UtilityFrontMatter>(filePath));
      } catch (err) {
        process.stderr.write(
          `Warning: skipping utility file with invalid front matter: ${filePath} (${String(err)})\n`,
        );
        return;
      }
      if (!data.title) return;

      const utility: Utility = {
        slug,
        title: data.title,
        lead: data.lead ?? "",
        permalink: data.permalink ?? `/utilities/${slug}/`,
        utilities: data.utilities ?? [],
      };

      utilities.set(slug, utility);
    }),
  );

  return utilities;
}
