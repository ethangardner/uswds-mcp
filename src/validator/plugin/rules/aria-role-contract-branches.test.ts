import { describe, it, expect, vi } from "vitest";
import { validate } from "../../index.js";
import type { ComponentSpec } from "../../specs/schema.js";

// No shipped spec uses these rule branches yet, so exercise them with a fixture spec.
vi.mock("../../specs/index.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../specs/index.js")>();
  const fixture: ComponentSpec = {
    component: "fixture",
    package: "usa-fixture",
    docs: "/components/fixture/",
    sources: ["fixture.twig"],
    parts: {
      region: {
        class: "usa-fixture",
        element: ["div", "section"],
        role: { required: "region" },
        aria: {
          "aria-hidden": { forbidden: true, reason: "It hides the part." },
          "aria-label": { required: true, elements: ["section"] },
        },
      },
      plain: { class: "usa-fixture__plain", element: ["div"], role: { forbidden: ["alert"] } },
    },
  };
  return { ...original, loadSpecs: () => [...original.loadSpecs(), fixture] };
});

const only = (ruleId: string) => async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === ruleId).map((m) => m.message);

describe("uswds/role-contract spec branches", () => {
  it.each([
    ["a missing required role", '<div class="usa-fixture"></div>', 'must have role="region"'],
    [
      "a different role than required",
      '<div class="usa-fixture" role="alert"></div>',
      'must have role="region"',
    ],
    [
      "a forbidden role",
      '<div class="usa-fixture__plain" role="alert"></div>',
      'must not have role="alert"',
    ],
    [
      "a forbidden role in another case",
      '<div class="usa-fixture__plain" role="ALERT"></div>',
      'must not have role="alert"',
    ],
    [
      "a forbidden role first in a fallback list",
      '<div class="usa-fixture__plain" role="alert status"></div>',
      'must not have role="alert"',
    ],
  ])("reports %s", async (_name, html, text) => {
    const messages = await only("uswds/role-contract")(html);
    expect(messages).toEqual([expect.stringContaining(text)]);
  });

  it.each([
    ["the required role", '<div class="usa-fixture" role="region"></div>'],
    ["the required role in another case", '<div class="usa-fixture" role="Region"></div>'],
    ["the required role before a fallback", '<div class="usa-fixture" role="region group"></div>'],
    ["a role that isn't forbidden", '<div class="usa-fixture__plain" role="group"></div>'],
  ])("allows %s", async (_name, html) => {
    expect(await only("uswds/role-contract")(html)).toEqual([]);
  });
});

describe("uswds/aria-contract spec branches", () => {
  it.each([
    [
      "a forbidden attribute",
      '<div class="usa-fixture" role="region" aria-hidden="true"></div>',
      "must not have aria-hidden. It hides the part.",
    ],
    [
      "a valueless forbidden attribute",
      '<div class="usa-fixture" role="region" aria-hidden></div>',
      "must not have aria-hidden. It hides the part.",
    ],
    [
      "a required attribute on its element",
      '<section class="usa-fixture" role="region"></section>',
      'is missing aria-label="…".',
    ],
  ])("reports %s", async (_name, html, message) => {
    expect(await only("uswds/aria-contract")(html)).toEqual([`"usa-fixture" ${message}`]);
  });

  it("applies an attribute rule only on its elements", async () => {
    expect(
      await only("uswds/aria-contract")('<div class="usa-fixture" role="region"></div>'),
    ).toEqual([]);
  });
});
