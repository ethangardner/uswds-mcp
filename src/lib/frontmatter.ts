import matter from "gray-matter";
import { readFile } from "node:fs/promises";

function deduplicateYamlKeys(raw: string): string {
  const fmRegex = /^---\n([\s\S]*?)\n---/;
  const match = raw.match(fmRegex);
  if (!match) return raw;

  const lines = match[1].split("\n");
  // Two-pass: record last line index for each top-level key, then filter
  const lastIdx = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const keyMatch = lines[i].match(/^([a-zA-Z_][a-zA-Z0-9_-]*):/);
    if (keyMatch) lastIdx.set(keyMatch[1], i);
  }
  const seen = new Set<string>();
  const cleaned = lines.filter((line, i) => {
    const keyMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_-]*):/);
    if (keyMatch) {
      const key = keyMatch[1];
      if (i < (lastIdx.get(key) ?? i)) return false; // earlier duplicate — drop it
      seen.add(key);
    }
    return true;
  });

  return raw.replace(match[1], cleaned.join("\n"));
}

export async function parseFrontMatter<T = Record<string, unknown>>(
  filePath: string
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

export async function readGuidanceFile(filePath: string): Promise<string | undefined> {
  try {
    const raw = await readFile(filePath, "utf8");
    // Guidance files have no front matter — content is pure markdown
    return raw.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function stripLiquid(markdown: string): string {
  return markdown
    .replace(/\{%-?\s[\s\S]*?-?%\}/g, "")    // {% ... %} including multiline
    .replace(/\{\{[^}]*\}\}/g, "")             // {{ ... }}
    .replace(/\{:[^}]*\}\s*/g, "")             // {:.attr} kramdown attributes
    .replace(/<[^>]+>/g, "")                   // HTML tags
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
