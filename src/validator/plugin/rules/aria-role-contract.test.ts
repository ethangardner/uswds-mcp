import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { expectRule } from "../../test-helpers/expect.js";
import { mutate, type Mutation } from "../../test-helpers/mutate.js";
import { specGoldenCases } from "../../test-helpers/spec-cases.js";

const only = (ruleId: string) => async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === ruleId);
const aria = only("uswds/aria-contract");
const role = only("uswds/role-contract");

const button = (attrs: string) =>
  `<div class="usa-accordion"><h4 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" ${attrs}>T</button></h4><div id="a1" class="usa-accordion__content">C</div></div>`;

describe("uswds/aria-contract", () => {
  it.each([
    {
      name: "a missing required attribute",
      html: button('aria-controls="a1"'),
      message: '"usa-accordion__button" is missing aria-expanded="false".',
    },
    {
      name: "an enum value outside the spec",
      html: button('aria-expanded="open" aria-controls="a1"'),
      message:
        '"usa-accordion__button" has aria-expanded="open"; use aria-expanded="false" or aria-expanded="true".',
    },
    {
      name: "a missing id reference",
      html: button('aria-expanded="false"'),
      message: '"usa-accordion__button" is missing aria-controls="…".',
    },
  ])("reports $name", async ({ html, message }) => {
    expect(await aria(html)).toEqual([
      expect.objectContaining({
        severity: "error",
        component: "accordion",
        part: "button",
        message,
        expected: expect.stringContaining('aria-expanded="false"'),
      }),
    ]);
  });

  it.each([
    {
      name: "a valueless attribute as present but not an allowed value",
      html: button('aria-expanded aria-controls="a1"'),
      message:
        '"usa-accordion__button" has aria-expanded=""; use aria-expanded="false" or aria-expanded="true".',
    },
    {
      name: "an empty id reference as missing",
      html: button('aria-expanded="false" aria-controls=""'),
      message: '"usa-accordion__button" is missing aria-controls="…".',
    },
    {
      name: "a valueless id reference as missing",
      html: button('aria-expanded="false" aria-controls'),
      message: '"usa-accordion__button" is missing aria-controls="…".',
    },
  ])("reports $name", async ({ html, message }) => {
    expect((await aria(html)).map((m) => m.message)).toEqual([message]);
  });

  it("leaves ARIA to the tag error on a part with the wrong element", async () => {
    const html = '<div class="usa-accordion"><div class="usa-accordion__button">T</div></div>';
    expect(await aria(html)).toEqual([]);
  });

  it("doesn't check id reference values (uswds/idref does)", async () => {
    expect(await aria(button('aria-expanded="true" aria-controls="nope"'))).toEqual([]);
  });

  it("accepts the reference markup", async () => {
    expect(await aria(button('aria-expanded="true" aria-controls="a1"'))).toEqual([]);
  });
});

describe("uswds/role-contract", () => {
  it.each([
    {
      name: "a role the spec doesn't allow",
      html: '<div class="usa-alert" role="banner"><div class="usa-alert__body"><p class="usa-alert__text">x</p></div></div>',
      expected: {
        severity: "error",
        message:
          '"usa-alert" has role="banner"; use role="alert", role="status", or role="region".',
      },
    },
    {
      name: "a role that overrides native semantics",
      html: button('role="link" aria-expanded="false" aria-controls="a1"'),
      expected: {
        severity: "warning",
        message:
          '"usa-accordion__button" has role="link", which overrides the native <button> semantics USWDS relies on.',
      },
    },
  ])("reports $name", async ({ html, expected }) => {
    expect(await role(html)).toEqual([expect.objectContaining(expected)]);
  });

  it.each([
    [
      "an allowed role",
      '<div class="usa-alert" role="status"><div class="usa-alert__body"></div></div>',
    ],
    [
      "a role with a fallback after an allowed one",
      '<div class="usa-alert" role="status alert"></div>',
    ],
    ["an allowed role in another case", '<div class="usa-alert" role="Status"></div>'],
    ["no role", '<div class="usa-alert"><div class="usa-alert__body"></div></div>'],
    ["a role on a generic element", '<div class="usa-alert__body" role="group"></div>'],
    [
      "a redundant role (no-redundant-role reports it)",
      button('role="button" aria-expanded="false" aria-controls="a1"'),
    ],
  ])("allows %s", async (_name, html) => {
    expect(await role(html)).toEqual([]);
  });
});

describe.each<[string, Mutation, string]>([
  [
    "usa-accordion",
    { type: "removeAttribute", cls: "usa-accordion__button", attr: "aria-expanded" },
    "uswds/aria-contract",
  ],
  [
    "usa-accordion",
    { type: "setAttribute", cls: "usa-accordion__button", attr: "aria-expanded", value: "open" },
    "uswds/aria-contract",
  ],
  [
    "usa-accordion",
    { type: "addRole", cls: "usa-accordion__button", role: "link" },
    "uswds/role-contract",
  ],
  [
    "usa-banner",
    { type: "removeAttribute", cls: "usa-banner__button", attr: "aria-expanded" },
    "uswds/aria-contract",
  ],
  ["usa-alert", { type: "addRole", cls: "usa-alert", role: "banner" }, "uswds/role-contract"],
])("%s mutation %j", (component, mutation, ruleId) => {
  const rows = specGoldenCases(component).map(({ id, html }) => ({
    id,
    mutated: mutate(html, mutation)!,
  }));

  it.each(rows)(`$id → ${ruleId} on the mutated line`, async ({ mutated }) => {
    expectRule(await validate(mutated.html), ruleId, { line: mutated.line });
  });
});
