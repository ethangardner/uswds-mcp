import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { expectRule } from "../../test-helpers/expect.js";
import { goldenCases } from "../../test-helpers/golden.js";
import { mutate, type Mutation } from "../../test-helpers/mutate.js";

const RULE = "uswds/idref";
const doc = (body: string) =>
  `<!doctype html><html lang="en"><head><title>T</title></head><body>${body}</body></html>`;
const idrefs = async (html: string, fragment: boolean) =>
  (await validate(fragment ? html : doc(html), { fragment })).messages.filter(
    (m) => m.ruleId === RULE,
  );

describe(RULE, () => {
  describe.each([
    ["aria-controls", '<button type="button" aria-controls="t">x</button>'],
    ["aria-describedby", '<input type="text" aria-label="x" aria-describedby="t">'],
    ["aria-labelledby", '<div role="region" aria-labelledby="t">x</div>'],
    ["aria-owns", '<div role="listbox" aria-label="x" aria-owns="t"></div>'],
    ["aria-details", '<button type="button" aria-details="t">x</button>'],
    [
      "aria-errormessage",
      '<input type="text" aria-label="x" aria-invalid="true" aria-errormessage="t">',
    ],
    [
      "aria-activedescendant",
      '<div role="listbox" tabindex="0" aria-label="x" aria-activedescendant="t"></div>',
    ],
    ["for", '<label for="t">x</label>'],
    ["headers", '<table><tr><th id="h">H</th></tr><tr><td headers="t">x</td></tr></table>'],
    ["list", '<input type="text" aria-label="x" list="t">'],
    ["form", '<button type="submit" form="t">x</button>'],
    ["href", '<a href="#t">x</a>'],
  ])("%s", (attr, html) => {
    const target = '<div id="t">target</div><div id="a">other</div>';

    it("passes when the target exists", async () => {
      expect(await idrefs(`${html}${target}`, false)).toEqual([]);
    });

    it.each([
      { fragment: false, severity: "error" },
      // A same-page link in a snippet is usually placeholder content (#101).
      { fragment: true, severity: attr === "href" ? "info" : "warning" },
    ])("reports a missing target (fragment: $fragment) as $severity", async (c) => {
      const messages = await idrefs(html, c.fragment);

      expect(messages).toEqual([
        expect.objectContaining({
          severity: c.severity,
          message: expect.stringContaining(`${attr}`),
        }),
      ]);
    });
  });

  it.each(['<a href="#">x</a>', '<a href="#top">x</a>', '<a href="/page#x">x</a>'])(
    "ignores %s",
    async (html) => {
      expect(await idrefs(html, false)).toEqual([]);
    },
  );

  it("checks each id in a list", async () => {
    const html = '<div id="a"></div><button type="button" aria-controls="a b">x</button>';

    expect(await idrefs(html, false)).toEqual([
      expect.objectContaining({ message: expect.stringContaining('id "b"') }),
    ]);
  });

  it("only checks for on label and output", async () => {
    expect(await idrefs('<p for="t">x</p>', false)).toEqual([]);
  });

  it("names the missing id and says where it must exist in fragment mode", async () => {
    const [message] = await idrefs('<label for="email">Email</label>', true);

    expect(message.message).toBe(
      'for="email" points at id "email", which isn\'t in this fragment. Make sure it exists on the page.',
    );
  });

  describe("a same-page link in a fragment", () => {
    it.each([
      {
        name: "a typo of an id in the snippet",
        html: '<a href="#mian">Skip</a><main id="main"></main>',
        severity: "warning",
      },
      {
        name: "an id that is not in the snippet",
        html: '<a href="#main-content">Skip</a>',
        severity: "info",
      },
      {
        name: "an id unlike any in the snippet",
        html: '<a href="#pricing">Skip</a><main id="main"></main>',
        severity: "info",
      },
    ])("reports $name as $severity", async ({ html, severity }) => {
      expect(await idrefs(html, true)).toEqual([expect.objectContaining({ severity })]);
    });
  });

  it.each([
    [
      "a plain <template> resolves against the document",
      '<div id="t"></div><template><label for="t">x</label></template>',
      0,
    ],
    [
      "a plain <template> still sees ids declared inside it",
      '<template><div id="t"></div></template><label for="t">x</label>',
      0,
    ],
    [
      "a shadow-root template is closed to the document",
      '<div id="t"></div><template shadowrootmode="open"><label for="t">x</label></template>',
      1,
    ],
    [
      "a shadow-root template resolves its own ids",
      '<template shadowrootmode="open"><div id="t"></div><label for="t">x</label></template>',
      0,
    ],
    [
      "a plain template nested in a shadow root uses the shadow scope",
      '<div id="t"></div><template shadowrootmode="open"><template><label for="t">x</label></template></template>',
      1,
    ],
    [
      "output[for] is an id list",
      '<div id="a"></div><div id="b"></div><output for="a b">x</output>',
      0,
    ],
    [
      "output[for] reports the missing id in a list",
      '<div id="a"></div><output for="a b">x</output>',
      1,
    ],
    ["a padded single-id value is unresolved", '<div id="t"></div><label for=" t ">x</label>', 1],
  ])("%s", async (_name, html, errors) => {
    expect(await idrefs(html, false)).toHaveLength(errors);
  });

  it("reports a spec-declared reference that points at the wrong part", async () => {
    const html =
      '<div class="usa-accordion"><h4 class="usa-accordion__heading">' +
      '<button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="x">T</button>' +
      '</h4><div id="a1" class="usa-accordion__content">C</div><p id="x">not content</p></div>';

    expect(await idrefs(html, true)).toEqual([
      expect.objectContaining({
        severity: "error",
        component: "accordion",
        part: "button",
        message:
          '"usa-accordion__button" aria-controls must point at a "usa-accordion__content", but "x" is a <p>.',
      }),
    ]);
  });
});

describe.each<[Mutation["type"], string]>([
  ["breakIdref", RULE],
  ["duplicateId", "no-dup-id"],
])("mutation suite: %s → %s", (type, ruleId) => {
  const rows = goldenCases()
    .map(({ id, html }) => ({ id, mutated: mutate(html, { type }) }))
    .filter((r) => r.mutated);
  let detected = 0;

  it.each(rows)("$id: $mutated.description fires on its line", async ({ mutated }) => {
    expectRule(await validate(mutated!.html), ruleId, { line: mutated!.line });
    detected++;
  });

  it("reports the detection rate", () => {
    console.log(`${ruleId} ${type} mutation detection: ${detected}/${rows.length}`);
    expect(rows.length).toBeGreaterThan(10);
  });
});
