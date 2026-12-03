import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { Pattern } from "../types.js";

let siteRoot: string;
let cleanup: () => Promise<void>;
let loadPatterns: () => Promise<Map<string, Pattern>>;

beforeAll(async () => {
  ({ siteRoot, cleanup } = await pinnedSiteFixture());
  const patternsDir = path.join(siteRoot, "pages/patterns");
  await mkdir(patternsDir, { recursive: true });

  await writeFile(
    path.join(patternsDir, "good.md"),
    [
      "---",
      "layout: pattern",
      "title: Good Pattern",
      "permalink: /patterns/good/",
      "---",
      "Body.",
    ].join("\n"),
  );

  // Invalid YAML — must be skipped, not allowed to crash the whole loader.
  await writeFile(
    path.join(patternsDir, "bad.md"),
    [
      "---",
      "layout: pattern",
      "title: [Unterminated",
      "permalink: /patterns/bad/",
      "---",
      "Body.",
    ].join("\n"),
  );

  await writeTree(
    {
      "Mixed-Case.md": sitePage([
        "layout: pattern",
        "title: Mixed Case",
        "permalink: /patterns/Mixed-Case/",
      ]),
    },
    patternsDir,
  );

  ({ loadPatterns } = await import("./patterns.js"));
});

afterAll(async () => {
  await cleanup();
});

describe("loadPatterns — resilience to malformed front matter", () => {
  it("loads the well-formed pattern and skips the malformed one instead of throwing", async () => {
    const patterns = await loadPatterns();

    // permalinkToSlug turns "/patterns/good/" into "patterns-good" (it
    // replaces every internal slash, not just the leading/trailing ones).
    expect(patterns.has("patterns-good")).toBe(true);
    expect(patterns.get("patterns-good")?.title).toBe("Good Pattern");
    expect(patterns.has("patterns-bad")).toBe(false);
    expect(patterns.size).toBe(2);
  });
});

describe("loadPatterns — slugs", () => {
  it("lowercases a mixed-case permalink's slug, so case-insensitive lookups can find it", async () => {
    expect((await loadPatterns()).get("patterns-mixed-case")?.slug).toBe("patterns-mixed-case");
  });
});
