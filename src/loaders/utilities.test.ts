import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { Utility, UtilityClass, UtilityClassGroup, UtilityClassTable } from "../types.js";

let siteRoot: string;
let cleanup: () => Promise<void>;
let loadUtilities: (table?: UtilityClassTable) => Promise<Map<string, Utility>>;

/** A utility page whose front matter lists `[base, var]` utilities. */
const utilityPage = (title: string, entries: Array<[string, string]>) =>
  sitePage([
    `title: ${title}`,
    "utilities:",
    ...entries.flatMap(([base, prop]) => [`  - base: ${base}`, `    var: ${prop}`]),
  ]);

/** Pages whose utilities share or nest bases, as the real `text` and `text-indent` ones do. */
const CLASS_PAGES: Record<string, string> = {
  "margin-and-padding.md": utilityPage("Margin", [["margin", "margin"]]),
  "height-and-width.md": utilityPage("Height and width", [["circle", "circle"]]),
  "color.md": utilityPage("Color", [
    ["bg", "background-color"],
    ["text", "color"],
  ]),
  "text-styles.md": utilityPage("Text styles", [
    ["text", "font-weight"],
    ["text", "whitespace"],
  ]),
  "paragraph-styles.md": utilityPage("Paragraphs", [
    ["text", "text-align"],
    ["text-indent", "text-indent"],
  ]),
  "layout-grid.md": sitePage(["title: Layout grid"]),
};

const utilityClass = (name: string, css: string): UtilityClass => ({
  class: name,
  rules: [{ selector: `.${name}`, css }],
});
const MARGIN_TOP_2 = { ...utilityClass("margin-top-2", "margin-top: 1rem"), variants: ["tablet:"] };
const MARGIN_0 = utilityClass("margin-0", "margin: 0");
const MARGIN_AUTO = { ...utilityClass("margin-auto", "margin: auto"), variants: ["tablet:"] };
const CIRCLE_1 = utilityClass("circle-1", "height: 0.5rem; width: 0.5rem; border-radius: 50%");
const TEXT_RED = utilityClass("text-red", "color: #e52207");
const TEXT_BOLD = utilityClass("text-bold", "font-weight: 700");
const TEXT_NO_WRAP = utilityClass("text-no-wrap", "white-space: nowrap");
const TEXT_CENTER = utilityClass("text-center", "text-align: center");
const TEXT_INDENT_0 = utilityClass("text-indent-0", "text-indent: 0");
const GRID_COL_6 = utilityClass("grid-col-6", "flex: 0 1 auto; width: 50%");

const CLASS_TABLE: UtilityClassTable = {
  "uswds-utilities": [
    MARGIN_TOP_2,
    MARGIN_0,
    MARGIN_AUTO,
    CIRCLE_1,
    TEXT_RED,
    TEXT_BOLD,
    TEXT_NO_WRAP,
    TEXT_CENTER,
    TEXT_INDENT_0,
    utilityClass("cursor-pointer", "cursor: pointer"),
  ],
  "usa-layout-grid": [GRID_COL_6],
};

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

  await writeTree(
    { "Display-Grid.md": sitePage(["title: Display grid"]), ...CLASS_PAGES },
    utilitiesDir,
  );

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

describe("loadUtilities — classes", () => {
  /** The groups a page's classes form, from `[variants, ...classes]` lists. */
  const groups = (...lists: Array<[string[], ...UtilityClass[]]>): UtilityClassGroup[] =>
    lists.map(([variants, ...classes]) => ({
      variants,
      rules: Object.fromEntries(classes.map((c) => [c.class, c.rules])),
    }));

  it.each([
    [
      "margin-and-padding",
      "a base only it has, grouped by their variants",
      groups([["tablet:"], MARGIN_TOP_2, MARGIN_AUTO], [[], MARGIN_0]),
    ],
    [
      "height-and-width",
      "a base only it has, though no property is named after it",
      groups([[], CIRCLE_1]),
    ],
    ["color", "a shared base, by the property its utility sets", groups([[], TEXT_RED])],
    [
      "text-styles",
      "a shared base, matching a property written without hyphens",
      groups([[], TEXT_BOLD, TEXT_NO_WRAP]),
    ],
    [
      "paragraph-styles",
      "the longest base a class starts with",
      groups([[], TEXT_CENTER, TEXT_INDENT_0]),
    ],
    ["layout-grid", "the package named after it", groups([[], GRID_COL_6])],
    ["good", "no utility, when it lists none", []],
  ])("gives %s the classes of %s", async (slug, _case, classes) => {
    expect((await loadUtilities(CLASS_TABLE)).get(slug)?.classes).toEqual(classes);
  });

  it("gives a class that no page's utilities name to no page", async () => {
    const pages = [...(await loadUtilities(CLASS_TABLE)).values()];
    const names = pages.flatMap((page) =>
      page.classes.flatMap((group) => Object.keys(group.rules)),
    );

    expect(names).not.toContain("cursor-pointer");
  });
});
