import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { loadReferenceData } from "../../data.js";
import { expectRule } from "../../test-helpers/expect.js";
import { goldenCases } from "../../test-helpers/golden.js";
import { mutate, type Mutation } from "../../test-helpers/mutate.js";

const RULE = "uswds/bem-structure";
const bem = async (html: string, fragment = true) =>
  (await validate(html, { fragment })).messages.filter((m) => m.ruleId === RULE);

describe(RULE, () => {
  it.each([
    {
      name: "a modifier without its base",
      html: '<button class="usa-button--outline" type="button">Go</button>',
      expected: [
        {
          severity: "error",
          line: 1,
          column: 16,
          message:
            '"usa-button--outline" is a modifier of "usa-button", which must be on the same element.',
          expected: 'class="usa-button usa-button--outline"',
          component: "button",
        },
      ],
    },
    {
      name: "an element nested outside its block",
      html: '<div class="usa-prose">\n  <div class="usa-card__body">x</div>\n</div>',
      expected: [
        {
          severity: "error",
          line: 2,
          message: '"usa-card__body" must be inside an element with class "usa-card".',
          expected: '<div class="usa-card">…<div class="usa-card__body">…</div>…</div>',
          component: "card",
        },
      ],
    },
    {
      name: "an element class at the fragment root",
      html: '<div class="usa-card__body">x</div>',
      expected: [{ severity: "warning", line: 1 }],
    },
    {
      name: "an element modifier without its element",
      html: '<div class="usa-card"><div class="usa-card__media--exdent">x</div></div>',
      expected: [{ severity: "error", message: expect.stringContaining('"usa-card__media"') }],
    },
  ])("reports $name", async ({ html, expected }) => {
    expect(await bem(html)).toEqual(expected.map((e) => expect.objectContaining(e)));
  });

  it.each([
    ["a block with its modifier", '<button class="usa-button usa-button--outline">Go</button>'],
    [
      "an exception inside the parent block the golden shows",
      '<div class="usa-banner"><div class="usa-media-block__img">x</div></div>',
    ],
    [
      "an element inside its block",
      '<div class="usa-card"><div class="usa-card__body">x</div></div>',
    ],
    [
      "a modified block ancestor",
      '<div class="usa-alert usa-alert--info"><div class="usa-alert__body"></div></div>',
    ],
    [
      "an unknown usa- class (class-known reports it)",
      '<div class="usa-zzz__qqq"></div><p class="usa-zzz--q"></p>',
    ],
    ["a project class", '<div class="card__body--wide"></div>'],
    ...["input", "textarea", "select", "input-group"].flatMap((control) =>
      ["error", "success"].map((state) => [
        `the shared ${state} state on usa-${control}`,
        `<div class="usa-${control} usa-input--${state}"></div>`,
      ]),
    ),
    [
      "the shared error state on a checkbox input",
      '<div class="usa-checkbox"><input class="usa-checkbox__input usa-input--error" type="checkbox"></div>',
    ],
  ])("allows %s", async (_name, html) => {
    expect(await bem(html)).toEqual([]);
  });

  it.each(["usa-input--error", "usa-input--success"])(
    "still reports %s on an element that is not a form control",
    async (modifier) => {
      const messages = await bem(`<button class="usa-button ${modifier}">Go</button>`);

      expect(messages).toEqual([
        expect.objectContaining({
          message: `"${modifier}" is a modifier of "usa-input", which must be on the same element.`,
        }),
      ]);
    },
  );

  it("reports a golden-exception class outside the parent block the golden shows", async () => {
    const found = await bem(
      '<div class="usa-prose"><div class="usa-media-block__img">x</div></div>',
    );

    expect(found).toEqual([expect.objectContaining({ severity: "error" })]);
  });

  it.each([
    ["li", "<ul"],
    ["dt", "<dl"],
    ["tr", "<table"],
  ])("suggests a valid parent for <%s>", async (tag, wrapper) => {
    const [message] = await bem(
      `<div class="usa-prose"><${tag} class="usa-card__body"></${tag}></div>`,
    );

    expect(message.expected).toMatch(new RegExp(`^${wrapper} class="usa-card">`));
    expect(message.expected).toMatch(new RegExp(`</${wrapper.slice(1)}>$`));
  });

  it("reports an element class with its own modifier once", async () => {
    const found = await bem(
      '<div class="usa-prose"><div class="usa-card__media usa-card__media--exdent">x</div></div>',
    );

    expect(found).toHaveLength(1);
  });

  it.each([
    ["the root", '<div class="usa-card__body">x</div>', [1]],
    [
      "descendants of a root element of the same block",
      '<div class="usa-card__body"><h3 class="usa-card__heading">x</h3></div>',
      [1, 1],
    ],
    ["descendants of an unrelated root", '<div><h3 class="usa-card__heading">x</h3></div>', [0]],
  ])("warns for %s only when the block can sit above the snippet", async (_name, html, warned) => {
    const found = await bem(html);

    expect(found.filter((m) => m.severity === "warning")).toHaveLength(
      warned.reduce((a, b) => a + b, 0),
    );
    expect(found).toHaveLength(warned.length);
  });

  it("errors on a root element class in a whole document", async () => {
    const doc =
      '<!doctype html><html lang="en"><head><title>T</title></head><body><div class="usa-card__body"></div></body></html>';

    expect(await bem(doc, false)).toEqual([expect.objectContaining({ severity: "error" })]);
  });

  it("allows golden-derived exceptions, each citing its golden file", () => {
    const { bemExceptions } = loadReferenceData().classes;

    expect(Object.keys(bemExceptions).length).toBeGreaterThan(0);
    for (const { parents, sources } of Object.values(bemExceptions)) {
      expect(parents.length).toBeGreaterThan(0);
      expect(sources.every((s) => /^[\w-]+\/[\w~-]+$/.test(s))).toBe(true);
    }
  });
});

describe.each<Mutation["type"]>(["removeBaseKeepModifier", "dropBlockParent"])(
  `${RULE} mutation suite: %s`,
  (type) => {
    const { bemExceptions } = loadReferenceData().classes;
    const rows = goldenCases()
      .map(({ id, html }) => ({ id, mutated: mutate(html, { type }) }))
      .filter(
        (r) =>
          r.mutated && !Object.keys(bemExceptions).some((c) => r.mutated!.description.endsWith(c)),
      );
    let detected = 0;

    it.each(rows)("$id: $mutated.description fires on its line", async ({ mutated }) => {
      expectRule(await validate(mutated!.html), RULE, { line: mutated!.line });
      detected++;
    });

    it("reports the detection rate", () => {
      console.log(`${RULE} ${type} mutation detection: ${detected}/${rows.length}`);
      expect(rows.length).toBeGreaterThan(10);
    });
  },
);
