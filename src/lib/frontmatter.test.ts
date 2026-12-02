import { describe, it, expect, afterEach, vi } from "vitest";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseFrontMatter, stripLiquid, tryParseFrontMatter } from "./frontmatter.js";

async function writeFixture(content: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "uswds-mcp-frontmatter-"));
  const filePath = path.join(dir, "fixture.md");
  await writeFile(filePath, content, "utf8");
  return filePath;
}

const cleanupDirs: string[] = [];

afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("parseFrontMatter — duplicate YAML key recovery", () => {
  it("keeps the last value when a single-line key is duplicated", async () => {
    const filePath = await writeFixture(
      ["---", "title: Old Title", "title: New Title", "---", "Body text."].join("\n"),
    );
    cleanupDirs.push(path.dirname(filePath));

    const { data } = await parseFrontMatter<{ title: string }>(filePath);
    expect(data.title).toBe("New Title");
  });

  it("drops an earlier duplicate key's entire multi-line value, without bleeding into a preceding key", async () => {
    // "authors" precedes the duplicated "tags" key. The buggy implementation
    // only strips the *header line* of the earlier "tags:" duplicate, not its
    // list items — so "- a"/"- b" survive and get silently appended to
    // "authors" once the "tags:" header they belonged to is removed.
    const filePath = await writeFixture(
      [
        "---",
        "authors:",
        "  - Jane",
        "tags:",
        "  - a",
        "  - b",
        "tags:",
        "  - c",
        "---",
        "Body text.",
      ].join("\n"),
    );
    cleanupDirs.push(path.dirname(filePath));

    const { data } = await parseFrontMatter<{ authors: string[]; tags: string[] }>(filePath);

    expect(data.authors).toEqual(["Jane"]);
    expect(data.tags).toEqual(["c"]);
  });

  it("leaves front matter with no duplicate keys unchanged", async () => {
    const filePath = await writeFixture(
      ["---", "title: Only Title", "tags:", "  - a", "  - b", "---", "Body text."].join("\n"),
    );
    cleanupDirs.push(path.dirname(filePath));

    const { data, content } = await parseFrontMatter<{ title: string; tags: string[] }>(filePath);
    expect(data.title).toBe("Only Title");
    expect(data.tags).toEqual(["a", "b"]);
    expect(content.trim()).toBe("Body text.");
  });
});

describe("tryParseFrontMatter", () => {
  it("returns the parsed front matter and body", async () => {
    const filePath = await writeFixture(["---", "title: Good", "---", "Body."].join("\n"));
    cleanupDirs.push(path.dirname(filePath));

    const parsed = await tryParseFrontMatter<{ title: string }>(filePath, "pattern");

    expect(parsed?.data.title).toBe("Good");
    expect(parsed?.content.trim()).toBe("Body.");
  });

  it("warns, naming the kind and file, and returns undefined when the YAML won't parse", async () => {
    const filePath = await writeFixture(["---", "title: [unclosed", "---"].join("\n"));
    cleanupDirs.push(path.dirname(filePath));
    const warn = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    await expect(tryParseFrontMatter(filePath, "pattern")).resolves.toBeUndefined();
    expect(String(warn.mock.calls[0]?.[0])).toContain(
      `Warning: skipping pattern file with invalid front matter: ${filePath}`,
    );
    warn.mockRestore();
  });
});

describe("stripLiquid — Kramdown attributes", () => {
  it.each([
    [
      "a span attribute before a word",
      "a [system color](/x/){:.token} token",
      "a [system color](/x/) token",
    ],
    [
      "a span attribute at the end of a list item",
      "- First\n  [a](/a/){:.display-block}\n- Second",
      "- First\n  [a](/a/)\n- Second",
    ],
    [
      "a span attribute before a heading",
      "- Last\n  [z](/z/){:.display-block}\n\n## Tools",
      "- Last\n  [z](/z/)\n\n## Tools",
    ],
    ["a block attribute on its own line", "Intro.\n{:#intro}\n\nNext.", "Intro.\n\nNext."],
  ])("removes %s without the whitespace around it", (_label, input, expected) => {
    expect(stripLiquid(input)).toBe(expected);
  });
});
