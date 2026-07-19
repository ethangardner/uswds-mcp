import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Component } from "../types.js";

let siteRoot: string;
let loadComponents: () => Promise<Map<string, Component>>;

beforeAll(async () => {
  siteRoot = await mkdtemp(path.join(tmpdir(), "uswds-mcp-site-"));

  await mkdir(path.join(siteRoot, "_components/good"), { recursive: true });
  await mkdir(path.join(siteRoot, "_components/bad"), { recursive: true });
  await mkdir(path.join(siteRoot, "_data/settings/components"), { recursive: true });
  await mkdir(path.join(siteRoot, "_includes"), { recursive: true });

  await writeFile(
    path.join(siteRoot, "_components/good/good.md"),
    [
      "---",
      "type: component",
      "title: Good Component",
      "permalink: /components/good/",
      "component:",
      "  name: Good",
      "  status: recommended",
      "  package: usa-good",
      "---",
      "Body.",
    ].join("\n"),
  );

  // Invalid YAML (unterminated flow sequence) — not the one specific error
  // gray-matter's parser self-heals, so this must propagate as a real error.
  await writeFile(
    path.join(siteRoot, "_components/bad/bad.md"),
    [
      "---",
      "type: component",
      "title: [Unterminated",
      "permalink: /components/bad/",
      "---",
      "Body.",
    ].join("\n"),
  );

  // Deliberately NOT creating _data/packages.yml or _data/lifecycle-status.yml —
  // exercises the "required metadata file is missing" crash path.

  process.env.USWDS_SITE_ROOT = siteRoot;

  ({ loadComponents } = await import("./components.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SITE_ROOT;
  await rm(siteRoot, { recursive: true, force: true });
});

describe("loadComponents — resilience to malformed/missing external content", () => {
  it("loads the well-formed component and skips the malformed one instead of throwing", async () => {
    const components = await loadComponents();

    expect(components.has("good")).toBe(true);
    expect(components.get("good")?.title).toBe("Good Component");
    expect(components.has("bad")).toBe(false);
  });

  it("does not crash when packages.yml / lifecycle-status.yml are missing", async () => {
    const components = await loadComponents();
    const good = components.get("good");

    expect(good?.packageInfo).toBeUndefined();
    expect(good?.lifecycleStatus).toBeUndefined();
  });
});
