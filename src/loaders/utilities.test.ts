import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import { assignedClassNames } from "../lib/test-support/utility-classes.js";
import UTILITY_CLASSES from "../data/utility-classes.json" with { type: "json" };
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

/** The declarations each plain fixture class, built by `utilityClass`, is listed as. */
const plainCss = new Map<UtilityClass, string>();
/** A class whose only rule is its plain `.name` selector. */
const utilityClass = (name: string, css: string, variants?: string[]): UtilityClass => {
  const built = {
    class: name,
    rules: [{ selector: `.${name}`, css }],
    ...(variants && { variants }),
  };
  plainCss.set(built, css);
  return built;
};
const MARGIN_TOP_2 = utilityClass("margin-top-2", "margin-top: 1rem", ["tablet:"]);
const MARGIN_0 = utilityClass("margin-0", "margin: 0");
const MARGIN_AUTO = utilityClass("margin-auto", "margin: auto", ["tablet:"]);
const MARGIN_PRINT_0: UtilityClass = {
  class: "margin-print-0",
  rules: [{ selector: ".margin-print-0", css: "margin: 0", atRules: ["@media print"] }],
};
const MARGIN_LIST_0: UtilityClass = {
  class: "margin-list-0",
  rules: [
    { selector: ".margin-list-0", css: "margin: 0" },
    { selector: ".margin-list-0>li", css: "margin: 0" },
  ],
};
const MARGIN_CHILDREN_0: UtilityClass = {
  class: "margin-children-0",
  rules: [{ selector: ".margin-children-0>*", css: "margin: 0" }],
};
const CIRCLE = utilityClass("circle", "border-radius: 50%");
const CIRCLE_1 = utilityClass("circle-1", "height: 0.5rem; width: 0.5rem; border-radius: 50%");
const TEXT_RED = utilityClass("text-red", "color: #e52207");
const TEXT_BOLD = utilityClass("text-bold", "font-weight: 700");
const TEXT_NO_WRAP = utilityClass("text-no-wrap", "white-space: nowrap");
/** Its page-deciding property is in its second rule, as `font-mono-*`'s family is. */
const TEXT_HEAVY: UtilityClass = {
  class: "text-heavy",
  rules: [
    { selector: "[class*=text-heavy]", css: "letter-spacing: 1px" },
    { selector: ".text-heavy", css: "font-weight: 900" },
  ],
};
const TEXT_CENTER = utilityClass("text-center", "text-align: center");
const TEXT_INDENT_0 = utilityClass("text-indent-0", "text-indent: 0");
const GRID_COL_6 = utilityClass("grid-col-6", "flex: 0 1 auto; width: 50%");

const CLASS_TABLE: UtilityClassTable = {
  "uswds-utilities": [
    MARGIN_TOP_2,
    MARGIN_0,
    MARGIN_AUTO,
    MARGIN_PRINT_0,
    MARGIN_LIST_0,
    MARGIN_CHILDREN_0,
    CIRCLE_1,
    CIRCLE,
    TEXT_RED,
    TEXT_BOLD,
    TEXT_NO_WRAP,
    TEXT_HEAVY,
    TEXT_CENTER,
    TEXT_INDENT_0,
    utilityClass("cursor-pointer", "cursor: pointer"),
    utilityClass("text-bold-center", "font-weight: 700; text-align: center"),
    utilityClass("text-align-last-center", "text-align-last: center"),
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
  let utilities: Map<string, Utility>;
  beforeAll(async () => {
    utilities = await loadUtilities(CLASS_TABLE);
  });

  /**
   * A page's class groups, built from `[variants, ...classes]` lists, with each group's classes
   * as entries so a comparison checks their order too. A plain class is listed as its
   * declarations, any other as its rules.
   */
  const groups = (...lists: Array<[string[], ...UtilityClass[]]>) =>
    lists.map(([variants, ...classes]) => ({
      variants,
      rules: classes.map((c) => [c.class, plainCss.get(c) ?? c.rules]),
    }));
  const ordered = (classes: UtilityClassGroup[] = []) =>
    classes.map(({ variants, rules }) => ({ variants, rules: Object.entries(rules) }));

  it.each([
    [
      "margin-and-padding",
      "a base only it has, grouped by their variants, keeping rules a plain one can't show",
      groups(
        [["tablet:"], MARGIN_TOP_2, MARGIN_AUTO],
        [[], MARGIN_0, MARGIN_PRINT_0, MARGIN_LIST_0, MARGIN_CHILDREN_0],
      ),
    ],
    [
      "height-and-width",
      "a base only it has, or named after it, though no property is",
      groups([[], CIRCLE_1, CIRCLE]),
    ],
    ["color", "a shared base, by the property its utility sets", groups([[], TEXT_RED])],
    [
      "text-styles",
      "a shared base, by a property written without hyphens or set in any rule",
      groups([[], TEXT_BOLD, TEXT_NO_WRAP, TEXT_HEAVY]),
    ],
    [
      "paragraph-styles",
      "the longest base a class starts with",
      groups([[], TEXT_CENTER, TEXT_INDENT_0]),
    ],
    ["layout-grid", "the package named after it", groups([[], GRID_COL_6])],
    ["good", "none, since it lists no utilities", []],
  ])("gives %s the classes of %s", (slug, _case, expected) => {
    expect(ordered(utilities.get(slug)?.classes)).toEqual(expected);
  });

  it.each([
    ["no page's utilities name", "cursor-pointer"],
    ["sets properties of two pages that share its base", "text-bold-center"],
    ["sets only a longer property than its base's utilities name", "text-align-last-center"],
  ])("gives a class that %s to no page", (_case, name) => {
    expect(assignedClassNames(utilities.values())).not.toContain(name);
  });
});

describe("the committed class table", () => {
  // pageForClass reads a class's properties by splitting each rule's css on "; ", so a value
  // that contains "; ", like a content string, would add a bogus property.
  it("splits every rule's css into `property: value` declarations", () => {
    const unsplittable = Object.values(UTILITY_CLASSES)
      .flat()
      .flatMap(({ class: name, rules }) =>
        rules
          .filter((rule) => !rule.css.split("; ").every((d) => /^[a-z-]+: \S/.test(d)))
          .map((rule) => `${name} ${rule.selector} { ${rule.css} }`),
      );

    expect(unsplittable).toEqual([]);
  });
});
