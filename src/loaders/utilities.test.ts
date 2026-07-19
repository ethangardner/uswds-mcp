import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Utility } from "../types.js";

let siteRoot: string;
let loadUtilities: () => Promise<Map<string, Utility>>;

beforeAll(async () => {
  siteRoot = await mkdtemp(path.join(tmpdir(), "uswds-mcp-utilities-"));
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

  process.env.USWDS_SITE_ROOT = siteRoot;
  ({ loadUtilities } = await import("./utilities.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SITE_ROOT;
  await rm(siteRoot, { recursive: true, force: true });
});

describe("loadUtilities — resilience to malformed front matter", () => {
  it("loads the well-formed utility and skips the malformed one instead of throwing", async () => {
    const utilities = await loadUtilities();

    expect(utilities.has("good")).toBe(true);
    expect(utilities.get("good")?.title).toBe("Good Utility");
    expect(utilities.has("bad")).toBe(false);
  });
});
