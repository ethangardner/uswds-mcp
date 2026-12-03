import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { Utility } from "../types.js";

let siteRoot: string;
let cleanup: () => Promise<void>;
let loadUtilities: () => Promise<Map<string, Utility>>;

beforeAll(async () => {
  ({ siteRoot, cleanup } = await pinnedSiteFixture());
  const utilitiesDir = path.join(siteRoot, "_utilities");
  await mkdir(utilitiesDir, { recursive: true });

  await writeFile(
    path.join(utilitiesDir, "good.md"),
    ["---", "title: Good Utility", "permalink: /utilities/good/", "---", "Body."].join("\n"),
  );

  // Invalid YAML — must be skipped, not allowed to crash the whole loader.
  await writeFile(
    path.join(utilitiesDir, "bad.md"),
    ["---", "title: [Unterminated", "permalink: /utilities/bad/", "---", "Body."].join("\n"),
  );

  await writeTree({ "Display-Grid.md": sitePage(["title: Display grid"]) }, utilitiesDir);

  ({ loadUtilities } = await import("./utilities.js"));
});

afterAll(async () => {
  await cleanup();
});

describe("loadUtilities — resilience to malformed front matter", () => {
  it("loads the well-formed utility and skips the malformed one instead of throwing", async () => {
    const utilities = await loadUtilities();

    expect(utilities.has("good")).toBe(true);
    expect(utilities.get("good")?.title).toBe("Good Utility");
    expect(utilities.has("bad")).toBe(false);
  });
});

describe("loadUtilities — slugs", () => {
  it("lowercases a mixed-case filename's slug, so case-insensitive lookups can find it", async () => {
    expect((await loadUtilities()).get("display-grid")).toMatchObject({
      slug: "display-grid",
      permalink: "/utilities/display-grid/",
    });
  });
});
