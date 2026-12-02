import matter from "gray-matter";
import { readFile } from "node:fs/promises";

let initNoteContent: string | null = null;

export async function loadInitNote(includesDir: string): Promise<void> {
  try {
    initNoteContent = await readFile(`${includesDir}/init-note.html`, "utf8");
  } catch {
    initNoteContent = null;
  }
}

function resolveIncludes(markdown: string): string {
  if (!markdown) return markdown;
  if (!initNoteContent) return markdown;

  // Replace {% include init-note.html %}
  return markdown.replace(/\{%-?\s*include\s+init-note\.html\s*-?%\}/g, initNoteContent);
}

function deduplicateYamlKeys(raw: string): string {
  const fmRegex = /^---\n([\s\S]*?)\n---/;
  const match = raw.match(fmRegex);
  if (!match) return raw;

  const lines = match[1].split("\n");

  // Group lines into blocks: each top-level "key:" line plus every indented
  // continuation line that follows it (its value). Duplicates must be
  // dropped as a whole block — dropping only the "key:" header line and
  // leaving multi-line values (lists, nested maps) behind lets them survive
  // and get silently reattached to whichever key precedes them.
  interface Block {
    key: string | null;
    lines: string[];
  }
  const blocks: Block[] = [];
  for (const line of lines) {
    const keyMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_-]*):/);
    if (keyMatch) {
      blocks.push({ key: keyMatch[1], lines: [line] });
    } else if (blocks.length > 0) {
      blocks[blocks.length - 1].lines.push(line);
    } else {
      blocks.push({ key: null, lines: [line] });
    }
  }

  const lastBlockIdxForKey = new Map<string, number>();
  blocks.forEach((block, i) => {
    if (block.key) lastBlockIdxForKey.set(block.key, i);
  });

  const kept = blocks.filter((block, i) => !block.key || lastBlockIdxForKey.get(block.key) === i);

  return raw.replace(match[1], kept.flatMap((block) => block.lines).join("\n"));
}

export async function parseFrontMatter<T = Record<string, unknown>>(
  filePath: string,
): Promise<{ data: T; content: string }> {
  const raw = await readFile(filePath, "utf8");
  try {
    const { data, content } = matter(raw);
    return { data: data as T, content };
  } catch (e) {
    if (e instanceof Error && e.message.includes("duplicated mapping key")) {
      const { data, content } = matter(deduplicateYamlKeys(raw));
      return { data: data as T, content };
    }
    throw e;
  }
}

/**
 * Parse a file's front matter, or warn and skip the file when it won't parse, so one bad file
 * drops out instead of failing its whole content type.
 *
 * @param kind - What the file is, for the warning, e.g. `pattern` or `color guidance`.
 * @returns The front matter and body, or undefined after writing the warning to stderr.
 */
export async function tryParseFrontMatter<T>(
  filePath: string,
  kind: string,
): Promise<{ data: T; content: string } | undefined> {
  try {
    return await parseFrontMatter<T>(filePath);
  } catch (err) {
    process.stderr.write(
      `Warning: skipping ${kind} file with invalid front matter: ${filePath} (${String(err)})\n`,
    );
    return undefined;
  }
}

export async function readGuidanceFile(filePath: string): Promise<string | undefined> {
  try {
    const raw = await readFile(filePath, "utf8");
    // Guidance files have no front matter — content is pure markdown
    const resolved = resolveIncludes(raw);
    return resolved.trim() || undefined;
  } catch {
    return undefined;
  }
}

/** A fenced Markdown code block, from its opening fence line to its closing one. */
export const FENCED_CODE = /^```[\s\S]*?^```/gm;

export function stripLiquid(markdown: string): string {
  return markdown
    .replace(/\{%-?\s[\s\S]*?-?%\}/g, "") // {% ... %} including multiline
    .replace(/\{\{[^}]*\}\}/g, "") // {{ ... }}
    .replace(/\{:[^}]*\}/g, "") // {:.attr} kramdown attributes; the whitespace around them is text
    .replace(/<[^>]+>/g, "") // HTML tags
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
