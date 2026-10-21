import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { expectRule } from "../../test-helpers/expect.js";
import { goldenCases } from "../../test-helpers/golden.js";
import { mutate } from "../../test-helpers/mutate.js";
import { specGoldenCases } from "../../test-helpers/spec-cases.js";

const RULE = "uswds/landmark-semantics";
const doc = (body: string) =>
  `<!doctype html><html lang="en"><head><title>T</title></head><body>${body}</body></html>`;
const landmarks = async (html: string, fragment = true) =>
  (await validate(html, { fragment })).messages.filter((m) => m.ruleId === RULE);

const banner = (attrs = 'aria-label="Official website of the United States government"') =>
  `<section class="usa-banner" ${attrs}><div class="usa-accordion"></div></section>`;
const header =
  '<header class="usa-header usa-header--basic"><div class="usa-navbar"></div></header>';

describe(RULE, () => {
  it.each([
    {
      name: "a header part on the wrong element",
      html: '<div class="usa-header"><div class="usa-navbar"></div></div>',
      expected: {
        component: "header",
        message: '"usa-header" must be a <header> landmark, not a <div>.',
      },
    },
    {
      name: "an unnamed banner section",
      html: banner(""),
      expected: {
        component: "banner",
        message:
          '"usa-banner" <section> needs an accessible name: add aria-label or aria-labelledby.',
      },
    },
    {
      name: "an empty aria-label on a nav",
      html: '<nav class="usa-nav" aria-label=""></nav>',
      expected: { component: "header", part: "root" },
    },
  ])("reports $name", async ({ html, expected }) => {
    expect(await landmarks(html)).toEqual([
      expect.objectContaining({ severity: "error", ...expected }),
    ]);
  });

  it.each([
    ["aria-label", banner()],
    ["aria-labelledby", '<h2 id="b">Gov</h2>' + banner('aria-labelledby="b"')],
    ["title", banner('title="Official website"')],
  ])("accepts an accessible name from %s", async (_name, html) => {
    expect(await landmarks(html)).toEqual([]);
  });

  it("warns in a document when the banner comes after the header", async () => {
    expect(await landmarks(doc(header + banner()), false)).toEqual([
      expect.objectContaining({
        severity: "warning",
        message: expect.stringMatching(/^"usa-banner" should come before the header/),
      }),
    ]);
    expect(await landmarks(doc(banner() + header), false)).toEqual([]);
  });

  it("doesn't check banner order in a fragment", async () => {
    expect(await landmarks(header + banner())).toEqual([]);
  });
});

describe("landmark mutations", () => {
  const headers = specGoldenCases("usa-header").flatMap(({ id, html }) => {
    const mutated = mutate(html, { type: "swapElement", cls: "usa-header", to: "div" });
    return mutated ? [{ id, mutated }] : [];
  });

  it.each(headers)("$id: header → div fires", async ({ mutated }) => {
    expectRule(await validate(mutated.html), RULE, { line: mutated.line });
  });

  it.each(specGoldenCases("usa-banner"))("$id: removing aria-label fires", async ({ html }) => {
    const mutated = mutate(html, {
      type: "removeAttribute",
      cls: "usa-banner",
      attr: "aria-label",
    })!;
    expectRule(await validate(mutated.html), RULE, { line: mutated.line });
  });

  const pages = goldenCases().filter((g) => g.kind === "page" && g.html.includes("</main>"));

  it.each(pages)("$id: a second <main> fires no-multiple-main", async ({ html }) => {
    const mutated = html.replace("</main>", "</main>\n<main></main>");
    expectRule(await validate(mutated), "no-multiple-main");
  });

  // Page templates render <body> without <html>/<head>; wrap them to check document mode.
  it.each(pages)("$id has no landmark messages as a whole document", async ({ html }) => {
    const page = `<!doctype html><html lang="en"><head><title>T</title></head>${html}</html>`;
    expect(await landmarks(page, false)).toEqual([]);
  });

  it("covers every page golden", () => {
    expect(pages.length).toBe(goldenCases().filter((g) => g.kind === "page").length);
  });
});
