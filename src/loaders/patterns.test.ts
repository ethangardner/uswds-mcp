import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Pattern } from "../types.js";

let siteRoot: string;
let loadPatterns: () => Promise<Map<string, Pattern>>;

beforeAll(async () => {
  siteRoot = await mkdtemp(path.join(tmpdir(), "uswds-mcp-patterns-"));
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

  process.env.USWDS_SITE_ROOT = siteRoot;
  ({ loadPatterns } = await import("./patterns.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SITE_ROOT;
  await rm(siteRoot, { recursive: true, force: true });
});

describe("loadPatterns — resilience to malformed front matter", () => {
  it("loads the well-formed pattern and skips the malformed one instead of throwing", async () => {
    const patterns = await loadPatterns();

    // permalinkToSlug turns "/patterns/good/" into "patterns-good" (it
    // replaces every internal slash, not just the leading/trailing ones).
    expect(patterns.has("patterns-good")).toBe(true);
    expect(patterns.get("patterns-good")?.title).toBe("Good Pattern");
    expect(patterns.has("patterns-bad")).toBe(false);
    expect(patterns.size).toBe(1);
  });
});
