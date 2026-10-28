import { describe, it, expect } from "vitest";
import { validate } from "./index.js";

// Patterns from eval/markup samples that produced false positives (#101).
const errors = async (source: string, options = {}) =>
  (await validate(source, options)).messages.filter((m) => m.severity === "error");

describe("eval false-positive regressions", () => {
  it.each([
    [
      "aria-label on a role-less element",
      '<li class="usa-pagination__item usa-pagination__overflow" aria-label="ellipsis">…</li>',
    ],
    [
      "autocapitalize on an email input",
      '<label class="usa-label" for="e">E</label><input class="usa-input" id="e" type="email" autocapitalize="off">',
    ],
    [
      "a lowercase doctype",
      '<!doctype html><html lang="en"><head><title>T</title></head><body></body></html>',
    ],
    [
      "role=columnheader on a sortable <th>",
      '<table class="usa-table"><thead><tr><th data-sortable scope="col" role="columnheader">A</th></tr></thead></table>',
    ],
    [
      '<a class="usa-nav__link">',
      '<nav class="usa-nav" aria-label="Primary"><ul class="usa-nav__primary usa-accordion"><li class="usa-nav__primary-item"><a class="usa-nav__link" href="/about"><span>About</span></a></li></ul></nav>',
    ],
    ['<p class="usa-hint">', '<p class="usa-hint" id="h">Hint</p>'],
  ])("HTML: no errors for %s", async (_name, html) => {
    expect(await errors(html, { fragment: !html.startsWith("<!") })).toEqual([]);
  });

  it("doesn't warn on USWDS's role=img convention for decorative images", async () => {
    const report = await validate(
      '<div class="usa-media-block"><img class="usa-media-block__img" src="i.svg" role="img" alt="" aria-hidden="true"></div>',
    );

    expect(report.messages.filter((m) => m.ruleId === "uswds/role-contract")).toEqual([]);
  });

  it("notes, but doesn't warn on, a placeholder #link in a fragment", async () => {
    const report = await validate('<a href="#parks">Parks</a>');

    expect(report.messages).toEqual([
      expect.objectContaining({ ruleId: "uswds/idref", severity: "info" }),
    ]);
  });

  it("still warns on other missing idrefs in a fragment, and errors in a document", async () => {
    expect((await validate('<label for="x">X</label>')).messages[0]).toMatchObject({
      severity: "warning",
    });
    const doc =
      '<!DOCTYPE html><html lang="en"><head><title>T</title></head><body><a href="#x">X</a></body></html>';
    expect((await validate(doc, { fragment: false })).messages).toContainEqual(
      expect.objectContaining({ ruleId: "uswds/idref", severity: "error" }),
    );
  });

  it("still requires a nav submenu button's ARIA", async () => {
    const html =
      '<nav class="usa-nav" aria-label="P"><ul class="usa-nav__primary usa-accordion"><li class="usa-nav__primary-item"><button type="button" class="usa-nav__link usa-accordion__button">A</button></li></ul></nav>';

    expect((await errors(html)).map((m) => m.ruleId)).toContain("uswds/aria-contract");
  });

  it("still errors on an element outside its block in plain HTML", async () => {
    expect(
      await errors('<div class="usa-prose"><div class="usa-card__body">x</div></div>'),
    ).toContainEqual(expect.objectContaining({ ruleId: "uswds/bem-structure" }));
  });
});

// Patterns from eval/markup labels the validator missed (#101).
describe("eval false-negative regressions", () => {
  it("reports role=presentation on the pagination overflow item once", async () => {
    const roles = (
      await validate(
        '<ul class="usa-pagination__list"><li class="usa-pagination__item usa-pagination__overflow" role="presentation"><span>…</span></li></ul>',
      )
    ).messages.filter((m) => m.ruleId === "uswds/role-contract");

    expect(roles).toEqual([expect.objectContaining({ severity: "error", part: "overflow" })]);
  });

  it("requires the sortable table's announcement region right after the table", async () => {
    const region =
      '<div class="usa-sr-only usa-table__announcement-region" aria-live="polite"></div>';
    const table =
      '<table class="usa-table"><caption>T</caption><tbody><tr><td>1</td></tr></tbody></table>';
    const misplaced = `<div class="usa-table-container--scrollable" tabindex="0">${table}</div>\n${region}`;

    expect(await errors(`${table}${region}`)).toEqual([]);
    expect(await errors(misplaced)).toEqual([
      expect.objectContaining({
        ruleId: "uswds/component-structure",
        line: 2,
        part: "announcementRegion",
      }),
    ]);
  });
});
