import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { completeSnippet, wrapInParents } from "./component-structure.js";
import { loadSpecs } from "../../specs/index.js";
import { expectRule } from "../../test-helpers/expect.js";
import { triageErrors } from "../../test-helpers/golden.js";
import { specGoldenCases, specMutationCases } from "../../test-helpers/spec-cases.js";

const RULE = "uswds/component-structure";
const structure = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === RULE);

/** An accordion with one item; `button`, `heading`, and `content` replace the defaults. */
const accordion = ({
  button = '<button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="a1">T</button>',
  heading = (inner: string) => `<h4 class="usa-accordion__heading">${inner}</h4>`,
  content = '<div id="a1" class="usa-accordion__content">C</div>',
} = {}) => `<div class="usa-accordion">\n${heading(button)}\n${content}\n</div>`;

describe(RULE, () => {
  it.each([
    {
      name: "a button written as a div",
      html: accordion({
        button:
          '<div class="usa-accordion__button" aria-expanded="false" aria-controls="a1">T</div>',
      }),
      expected: {
        line: 2,
        part: "button",
        message: '"usa-accordion__button" must be a <button>, not a <div>.',
        expected:
          '<button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="…">…</button>',
      },
    },
    {
      name: "a missing type",
      html: accordion({
        button:
          '<button class="usa-accordion__button" aria-expanded="false" aria-controls="a1">T</button>',
      }),
      expected: {
        line: 2,
        message: expect.stringMatching(
          /^"usa-accordion__button" is missing the required attribute type="button"\. Without/,
        ),
      },
    },
    {
      name: "a valueless attribute",
      html: accordion({
        button:
          '<button type class="usa-accordion__button" aria-expanded="false" aria-controls="a1">T</button>',
      }),
      expected: {
        line: 2,
        message: '"usa-accordion__button" has type=""; use type="button".',
      },
    },
    {
      name: "a content panel outside its accordion",
      html: '<div id="a1" class="usa-accordion__content">C</div>',
      expected: {
        line: 1,
        severity: "warning",
        expected:
          '<div class="usa-accordion"><h1 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="…">…</button></h1><div id="…" class="usa-accordion__content">…</div></div>',
      },
    },
    {
      name: "a disallowed attribute value",
      html: accordion({
        button:
          '<button type="submit" class="usa-accordion__button" aria-expanded="false" aria-controls="a1">T</button>',
      }),
      expected: {
        line: 2,
        message: '"usa-accordion__button" has type="submit"; use type="button".',
      },
    },
    {
      name: "a button outside its heading",
      html: accordion({ heading: (inner) => inner }),
      expected: {
        line: 2,
        message: expect.stringMatching(
          /^"usa-accordion__button" must be a direct child of "usa-accordion__heading"/,
        ),
      },
    },
    {
      name: "a forbidden attribute",
      html: accordion({ content: '<div id="a1" class="usa-accordion__content" hidden>C</div>' }),
      expected: {
        line: 3,
        message: expect.stringMatching(/^"usa-accordion__content" must not have "hidden"/),
      },
    },
    {
      name: "a missing id",
      html: accordion({ content: '<div class="usa-accordion__content">C</div>' }),
      expected: { line: 3, message: '"usa-accordion__content" must have an id.' },
    },
    {
      name: "a root with no required child",
      html: '<div class="usa-accordion">\n</div>',
      expected: {
        line: 1,
        message: '"usa-accordion" must contain a "usa-accordion__button".',
      },
    },
  ])("reports $name", async ({ html, expected }) => {
    expect(await structure(html)).toEqual([
      expect.objectContaining({
        severity: "error",
        component: "accordion",
        docsUrl: "https://designsystem.digital.gov/components/accordion/",
        source: "packages/usa-accordion/src/usa-accordion.twig",
        ...expected,
      }),
    ]);
  });

  it("suggests a missing required child with the child's own parent chain", async () => {
    const [message] = await structure('<div class="usa-accordion">\n</div>');

    expect(message.expected).toBe(
      '<div class="usa-accordion"><h1 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="…">…</button></h1></div>',
    );
  });

  it.each([
    { name: "a link without type", html: '<a class="usa-button" href="#">Go</a>', messages: [] },
    {
      name: "a button without href",
      html: '<button type="button" class="usa-button">Go</button>',
      messages: [],
    },
    {
      name: "an input without href",
      html: '<input type="submit" class="usa-button" value="Go" />',
      messages: [],
    },
    {
      name: "a link without href",
      html: '<a class="usa-button">Go</a>',
      messages: [/^"usa-button" is missing the required attribute "href"\./],
    },
    {
      name: "a button without type",
      html: '<button class="usa-button">Go</button>',
      messages: [/^"usa-button" is missing the required attribute type="button"\./],
    },
    {
      name: "an input without type",
      html: '<input class="usa-button" value="Go" />',
      messages: [/^"usa-button" is missing the required attribute type="button"\./],
    },
  ])(
    "applies element-scoped attribute rules only to their elements: $name",
    async ({ html, messages }) => {
      const found = await structure(html);
      expect(found.map((m) => m.message)).toEqual(messages.map((m) => expect.stringMatching(m)));
    },
  );

  it("builds the expected snippet from the attributes that apply to the part's first element", async () => {
    const [message] = await structure('<div class="usa-button">Go</div>');

    expect(message.expected).toBe('<button type="button" class="usa-button">…</button>');
  });

  it("warns, not errors, when a part's parent may be outside the fragment", async () => {
    const html =
      '<h4 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="x">T</button></h4>';

    expect(await structure(html)).toEqual([expect.objectContaining({ severity: "warning" })]);
  });

  it("skips parts reused by another component's structure", async () => {
    const banner =
      '<header class="usa-banner__header"><button type="button" class="usa-accordion__button usa-banner__button" aria-expanded="false" aria-controls="b"></button></header>';

    const accordionMessages = (await structure(banner)).filter((m) => m.component === "accordion");
    expect(accordionMessages).toEqual([]);
  });

  it("accepts the reference markup", async () => {
    expect(await structure(accordion())).toEqual([]);
  });
});

const specParts = loadSpecs().flatMap((spec) =>
  Object.entries(spec.parts).map(([name, part]) => ({
    spec,
    name,
    part,
    component: spec.component,
  })),
);

describe(`${RULE}: suggested fixes`, () => {
  it.each(specParts.filter(({ part }) => part.parent))(
    "$component $name: the parent-chain suggestion passes the rule",
    async ({ spec, name }) => {
      expect(await structure(wrapInParents(spec, name))).toEqual([]);
    },
  );

  it.each(specParts.filter(({ part }) => part.requiredChildren))(
    "$component $name: the suggestion with its required children passes the rule",
    async ({ spec, name }) => {
      expect(await structure(completeSnippet(spec, name))).toEqual([]);
    },
  );
});

describe.each(loadSpecs().map((s) => s.package))(`${RULE}: %s spec`, (component) => {
  it.each(specGoldenCases(component))(
    "golden $id has no unexcused errors",
    async ({ id, html }) => {
      expect(triageErrors(id, (await validate(html)).messages).unexpected).toEqual([]);
    },
  );

  const rows = specMutationCases(component);
  let detected = 0;

  it.each(rows)(
    "$id: $mutated.description fires $ruleId on its line",
    async ({ mutated, ruleId }) => {
      expectRule(await validate(mutated.html), ruleId, { line: mutated.line });
      detected++;
    },
  );

  it("reports the detection rate", () => {
    console.log(`${RULE} ${component} mutation detection: ${detected}/${rows.length}`);
    expect(rows.length).toBeGreaterThan(0);
  });
});
