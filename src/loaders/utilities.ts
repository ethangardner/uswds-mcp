import path from "node:path";
import { glob } from "glob";
import { tryParseFrontMatter } from "../lib/frontmatter.js";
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
      const slug = path.basename(filePath, ".md").toLowerCase();
      if (slug === "overview") return;

      const parsed = await tryParseFrontMatter<UtilityFrontMatter>(filePath, "utility");
      if (!parsed) return;
      const { data } = parsed;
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
