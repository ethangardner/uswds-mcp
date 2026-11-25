import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { writeTree } from "./test-support/file-tree.js";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { CONDITIONAL_JS, jsRequirement, markupRequiresJs } from "./js-requirements.js";

const roots: string[] = [];
afterAll(() => Promise.all(roots.map((r) => rm(r, { recursive: true, force: true }))));

describe("jsRequirement", () => {
  let root: string;

  beforeAll(async () => {
    root = await writeTree({
      "packages/usa-accordion/src/index.js": "//",
      "packages/usa-table/src/index.js": "//",
      "packages/usa-button/src/index.js": "//",
      "packages/usa-footer/src/styles/_x.scss": "//",
      "packages/usa-alert/src/styles/_usa-alert.scss": "//",
    });
    roots.push(root);
  });

  it.each([
    ["usa-accordion", "always"],
    ["usa-table", "conditional"],
    ["usa-button", "conditional"],
    ["usa-footer", "none"],
    ["usa-alert", "none"],
    ["usa-missing", "none"],
  ])("%s -> %s", (pkg, expected) => {
    expect(jsRequirement(root, pkg)).toBe(expected);
  });
});

describe("markupRequiresJs", () => {
  it.each([
    ["sortable table header", '<table class="usa-table"><th data-sortable scope="col">', true],
    ["plain table header", '<table class="usa-table"><th scope="col">', false],
    ["big footer", '<footer class="usa-footer usa-footer--big">', true],
    ["slim footer", '<footer class="usa-footer usa-footer--slim">', false],
    ["link styled as a button", '<a class="usa-button usa-button--big" href="#">', true],
    ["native button", '<button class="usa-button" type="button">', false],
    ["language dropdown", '<ul class="usa-language__submenu">', true],
    ["language selector without a dropdown", '<div class="usa-language">', false],
    ["search toggle hook", '<button class="js-search-button">', true],
    ["search with a native button", '<button class="usa-button">', false],
    [
      "link-button inside a card",
      '<li class="usa-card"><a href="#" class="usa-button">Go</a></li>',
      true,
    ],
    ["markup with no conditional hook", '<div class="usa-accordion">', false],
  ])("%s", (_label, markup, expected) => {
    expect(markupRequiresJs(markup)).toBe(expected);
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
