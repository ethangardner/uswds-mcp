import { describe, it, expect, afterAll } from "vitest";
import { rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { writeTree } from "./test-support/file-tree.js";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { CONDITIONAL_JS, jsRequirement, markupRequiresJs } from "./js-requirements.js";

const roots: string[] = [];
afterAll(() => Promise.all(roots.map((r) => rm(r, { recursive: true, force: true }))));

describe("jsRequirement", () => {
  it.each([
    ["usa-accordion", "always"],
    ["usa-table", "conditional"],
    ["usa-button", "conditional"],
    ["usa-alert", "none"],
    ["usa-missing", "none"],
  ])("%s -> %s", async (pkg, expected) => {
    const root = await writeTree({
      "packages/usa-accordion/src/index.js": "//",
      "packages/usa-table/src/index.js": "//",
      "packages/usa-button/src/index.js": "//",
      "packages/usa-alert/src/styles/_usa-alert.scss": "//",
    });
    roots.push(root);

    expect(jsRequirement(root, pkg)).toBe(expected);
  });

  it("is none for a conditional package that ships no src/index.js", async () => {
    const root = await writeTree({ "packages/usa-table/src/styles/_x.scss": "//" });
    roots.push(root);

    expect(jsRequirement(root, "usa-table")).toBe("none");
  });
});

describe("markupRequiresJs", () => {
  it.each([
    ["usa-table", '<table class="usa-table"><th data-sortable scope="col">', true],
    ["usa-table", '<table class="usa-table"><th scope="col">', false],
    ["usa-footer", '<footer class="usa-footer usa-footer--big">', true],
    ["usa-footer", '<footer class="usa-footer usa-footer--slim">', false],
    ["usa-button", '<a class="usa-button usa-button--big" href="#">', true],
    ["usa-button", '<button class="usa-button" type="button">', false],
    ["usa-language-selector", '<ul class="usa-language__submenu">', true],
    ["usa-language-selector", '<div class="usa-language">', false],
    ["usa-search", '<button class="js-search-button">', true],
    ["usa-search", '<button class="usa-button">', false],
    ["usa-accordion", '<div class="usa-accordion">', false],
  ])("%s: %s -> %s", (pkg, markup, expected) => {
    expect(markupRequiresJs(pkg, markup)).toBe(expected);
  });
});

describe.skipIf(!existsSync(USWDS_SOURCE_ROOT))("CONDITIONAL_JS against the pinned source", () => {
  it.each(Object.entries(CONDITIONAL_JS).map(([pkg, { hook }]) => [pkg, hook]))(
    "%s: its JS still contains the hook %s",
    (pkg, hook) => {
      const source = readFileSync(
        path.join(USWDS_SOURCE_ROOT, "packages", pkg, "src/index.js"),
        "utf8",
      );

      expect(source).toContain(hook);
    },
  );
});
