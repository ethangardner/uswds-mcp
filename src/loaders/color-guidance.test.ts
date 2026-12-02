import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { ColorGuidance } from "../types.js";

const page = (slug: string, title: string, lead: string, body: string) =>
  [
    "---",
    `permalink: /design-tokens/color/${slug === "landing" ? "" : `${slug}/`}`,
    "layout: styleguide",
    `title: ${title}`,
    "category: Design tokens",
    `lead: ${lead}`,
    "type: docs",
    "---",
    body,
  ].join("\n");

const SLUGS = [
  "overview",
  "theme-tokens",
  "state-tokens",
  "system-tokens",
  "system-palette-adjust",
  "landing",
];

let cleanup: () => Promise<void>;
let guidance: Map<string, ColorGuidance>;

beforeAll(async () => {
  const fixture = await pinnedSiteFixture();
  cleanup = fixture.cleanup;
  await writeTree(
    Object.fromEntries(
      SLUGS.map((slug) => [
        `pages/design-tokens/color/${slug}.md`,
        page(
          slug,
          slug === "overview" ? "Using color" : slug,
          `Lead for ${slug}.`,
          slug === "overview"
            ? "{% assign colors = site.data.tokens.color %}\n\n<style>.swatch { color: red; }</style>\n\n## Magic number\nA magic number of 50+ results in AA contrast.\n\n<div>Readable HTML text.</div>"
            : `Guidance for ${slug}.`,
        ),
      ]),
    ),
    fixture.siteRoot,
  );

  const { loadColorGuidance } = await import("./color-guidance.js");
  guidance = await loadColorGuidance();
});

afterAll(async () => cleanup());

describe("loadColorGuidance", () => {
  it("loads each color design-token page with its title, lead and guidance body", () => {
    expect([...guidance.keys()].sort()).toEqual([...SLUGS].sort());
    expect(guidance.get("overview")).toEqual({
      slug: "overview",
      title: "Using color",
      lead: "Lead for overview.",
      permalink: "/design-tokens/color/overview/",
      body: "## Magic number\nA magic number of 50+ results in AA contrast.\n\nReadable HTML text.",
    });
  });
});
