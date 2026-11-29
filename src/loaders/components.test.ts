import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import { writeTree } from "../lib/test-support/file-tree.js";
import type { Component } from "../types.js";

let siteRoot: string;
let cleanup: () => Promise<void>;
let loadComponents: (sourceRoot?: string) => Promise<Map<string, Component>>;

function componentFrontMatter(slug: string, pkg: string, title = slug) {
  return [
    "---",
    "type: component",
    `title: ${title}`,
    `permalink: /components/${slug}/`,
    "component:",
    `  name: ${slug}`,
    "  status: recommended",
    `  package: ${pkg}`,
    "---",
    "Body.",
  ].join("\n");
}

beforeAll(async () => {
  ({ siteRoot, cleanup } = await pinnedSiteFixture());

  await mkdir(path.join(siteRoot, "_components/good"), { recursive: true });
  await mkdir(path.join(siteRoot, "_components/bad"), { recursive: true });
  await mkdir(path.join(siteRoot, "_components/mismatched/guidance"), { recursive: true });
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

  // Directory name ("mismatched") differs from the permalink-derived slug ("renamed") —
  // the real-world case is `_components/sidenav/` serving permalink /components/side-navigation/.
  await writeFile(
    path.join(siteRoot, "_components/mismatched/mismatched.md"),
    [
      "---",
      "type: component",
      "title: Renamed",
      "permalink: /components/renamed/",
      "component:",
      "  name: Renamed",
      "  status: recommended",
      "  package: usa-renamed",
      "---",
      "Body.",
    ].join("\n"),
  );
  await writeFile(
    path.join(siteRoot, "_components/mismatched/guidance/when-to-use.md"),
    "Use when renamed.",
  );

  // Deliberately NOT creating _data/packages.yml or _data/lifecycle-status.yml —
  // exercises the "required metadata file is missing" crash path.

  ({ loadComponents } = await import("./components.js"));
});

afterAll(async () => {
  await cleanup();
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

  it("loads guidance from the file's own directory, even when it differs from the permalink slug", async () => {
    const components = await loadComponents();

    expect(components.get("renamed")?.guidance.whenToUse).toBe("Use when renamed.");
  });
});

describe("loadComponents — requiresJs from the source tree", () => {
  const SLUGS = ["has-js", "no-js", "table"];
  let sourceRoot: string;

  beforeAll(async () => {
    // Every package depends on uswds-core (a Sass dependency), so a fix that still keys off
    // dependency names instead of the source tree would wrongly flag all or none.
    await writeTree(
      {
        ...Object.fromEntries(
          SLUGS.map((slug) => [
            `_components/${slug}/${slug}.md`,
            componentFrontMatter(slug, `usa-${slug}`),
          ]),
        ),
        "_data/packages.yml": SLUGS.flatMap((slug) => [
          `- name: usa-${slug}`,
          "  fullSize: 1",
          "  sourceSize: 1",
          "  dependencies: [uswds-core]",
        ]).join("\n"),
      },
      siteRoot,
    );
    sourceRoot = await writeTree({
      "packages/usa-has-js/src/index.js": "// initializes behavior",
      "packages/usa-table/src/index.js": "th[data-sortable]",
    });
  });

  afterAll(async () => {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(path.join(siteRoot, "_data/packages.yml"), { force: true });
    await Promise.all(
      SLUGS.map((slug) => rm(path.join(siteRoot, "_components", slug), { recursive: true })),
    );
  });

  it("flags requiresJs only for the package with packages/<pkg>/src/index.js", async () => {
    const components = await loadComponents(sourceRoot);

    expect(components.get("has-js")?.jsInitialization).toMatchObject({ requiresJs: true });
    expect(components.get("no-js")?.jsInitialization).toBeUndefined();
  });

  it("does not flag a conditional package, and says when it needs JS", async () => {
    const components = await loadComponents(sourceRoot);

    expect(components.get("table")?.jsInitialization).toMatchObject({
      requiresJs: false,
      requiredWhen: expect.stringContaining("sortable"),
    });
  });
});
