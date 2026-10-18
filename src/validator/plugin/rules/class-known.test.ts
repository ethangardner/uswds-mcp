import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { loadReferenceData } from "../../data.js";
import { expectRule } from "../../test-helpers/expect.js";
import { goldenCases } from "../../test-helpers/golden.js";
import { mutate, usaClassTokens } from "../../test-helpers/mutate.js";
import { validateWith } from "../../test-helpers/validate-with.js";

const RULE = "uswds/class-known";

describe(RULE, () => {
  it.each([
    {
      name: "typo'd element",
      cls: "usa-alert__header",
      expected: "usa-alert__heading",
      docsUrl: "https://designsystem.digital.gov/components/alert/",
    },
    {
      name: "typo'd modifier",
      cls: "usa-button--outlined",
      expected: "usa-button--outline",
      docsUrl: "https://designsystem.digital.gov/components/button/",
    },
    {
      name: "wrong block",
      cls: "usa-acordion__button",
      expected: "usa-accordion__button",
      docsUrl: "https://designsystem.digital.gov/components/accordion/",
    },
    {
      name: "renamed package",
      cls: "usa-radio__inputs",
      expected: "usa-radio__input",
      docsUrl: "https://designsystem.digital.gov/components/radio-buttons/",
    },
  ])("suggests $expected for a $name", async ({ cls, expected, docsUrl }) => {
    const report = await validate(`<div>\n  <p class="usa-prose ${cls}">x</p>\n</div>`);
    const message = expectRule(report, RULE, { line: 2 });

    expect(message).toMatchObject({
      severity: "error",
      message: `"${cls}" is not a USWDS class. Did you mean "${expected}"?`,
      expected,
      docsUrl,
      column: 23,
      endColumn: 23 + cls.length,
    });
  });

  it("reports an unknown class with no close match without a suggestion", async () => {
    const message = expectRule(await validate('<p class="usa-qqqqqqqq">x</p>'), RULE);

    expect(message.message).toBe('"usa-qqqqqqqq" is not a USWDS class.');
    expect(message.expected).toBeUndefined();
  });

  it.each([
    { options: undefined, messages: [] },
    { options: { unknownClasses: "ignore" }, messages: [] },
    {
      options: { unknownClasses: "warn" },
      messages: [expect.objectContaining({ ruleId: RULE, severity: "warning" })],
    },
  ])("handles non-usa classes with options $options", async ({ options, messages }) => {
    const report = await validateWith('<p class="my-app-thing">x</p>', {
      [RULE]: options ? ["error", options] : "error",
    });

    expect(report.messages).toEqual(messages);
  });

  it("documents itself", async () => {
    const { uswdsPlugin } = await import("../index.js");
    const Rule = uswdsPlugin.rules![RULE]!;

    expect(new Rule({}).documentation(undefined as never)).toMatchObject({
      description: expect.stringContaining("USWDS"),
    });
  });
});

describe(`${RULE} mutation suite`, () => {
  const known = new Set(loadReferenceData().classes.all);
  // Up to three spread-out class tokens per golden render keeps the suite to a few seconds.
  const rows = goldenCases().flatMap(({ id, html }) => {
    const count = usaClassTokens(html).length;
    const picks = [...new Set([0, Math.floor(count / 2), count - 1])].filter((n) => n >= 0);
    return picks
      .map((nth) => ({ id, mutated: mutate(html, { type: "misspellClass", nth }) }))
      .filter((r) => r.mutated && !known.has(r.mutated.description.split(" → ")[1]));
  });
  let detected = 0;

  it.each(rows)("$id: $mutated.description fires on its line", async ({ mutated }) => {
    expectRule(await validate(mutated!.html), RULE, { line: mutated!.line });
    detected++;
  });

  it("reports the detection rate", () => {
    console.log(`${RULE} mutation detection: ${detected}/${rows.length}`);
    expect(detected).toBe(rows.length);
  });
});
