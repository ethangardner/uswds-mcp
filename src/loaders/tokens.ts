import path from "node:path";
import { readFile } from "node:fs/promises";
import { glob } from "glob";
import { TOKENS_DIR } from "../config.js";

/**
 * Read the site's design token files as they are, one category per file.
 *
 * The `meta.yml` files are left out: they only list the site's navigation order, not tokens.
 *
 * @returns Each file's text, keyed by its path under `_data/tokens` without `.yml`, e.g.
 *   `spacing` or `typesetting/size`.
 */
export async function loadTokens(): Promise<Map<string, string>> {
  const files = await glob("**/*.yml", { cwd: TOKENS_DIR, ignore: "**/meta.yml" });
  const entries = await Promise.all(
    files.sort().map(async (file) => {
      const category = file
        .split(path.sep)
        .join("/")
        .replace(/\.yml$/, "");
      return [category, await readFile(path.join(TOKENS_DIR, file), "utf8")] as const;
    }),
  );
  return new Map(entries);
}
