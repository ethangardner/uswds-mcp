import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Write `files` (relative path → content) under `root`, creating directories as needed, so a
 * test can declare a source tree as a table.
 *
 * @param root - Directory to write into. When omitted, a fresh temp directory is created; the
 *   caller removes it.
 * @returns The directory written into.
 */
export async function writeTree(files: Record<string, string>, root?: string): Promise<string> {
  const dir = root ?? (await mkdtemp(path.join(tmpdir(), "file-tree-")));
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), content);
  }
  return dir;
}

/**
 * A site page as Jekyll reads it: YAML front matter between `---` lines, then the body.
 *
 * @param frontMatter - The front matter's lines, e.g. `["title: Landing", "type: docs"]`.
 * @param body - The page body; empty by default.
 */
export const sitePage = (frontMatter: string[], body = "") =>
  ["---", ...frontMatter, "---", body].join("\n");
