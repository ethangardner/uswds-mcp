import { describe, it, expect } from "vitest";
import docs from "../docs.json" with { type: "json" };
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

  it.each([
    { cls: "usa-in-page-nav__lnk", component: "in-page-navigation" },
    { cls: "usa-input-prefix__x", component: "input-prefix-suffix" },
    { cls: "usa-input-suffix__x", component: "input-prefix-suffix" },
    { cls: "usa-language__lnk", component: "language-selector" },
    { cls: "usa-checklist__itm", component: "validation" },
    { cls: "usa-textarea--erorr", component: "textarea" },
  ])("links $cls to the $component docs", async ({ cls, component }) => {
    const message = expectRule(await validate(`<p class="${cls}">x</p>`), RULE);

    expect(message.component).toBe(component);
    expect(message.docsUrl).toBe(`https://designsystem.digital.gov/components/${component}/`);
  });

  it("keys docs.json by BEM blocks that exist in the class vocabulary", () => {
    const blocks = new Set(Object.keys(loadReferenceData().classes.blocks));
    const orphans = Object.keys(docs).filter((key) => !blocks.has(key));

    expect(orphans).toEqual([]);
  });

  it.each(["usa-card__title", "usa-modal__title", "usa-input--large"])(
    "does not suggest a semantically different class for %s",
    async (cls) => {
      const message = expectRule(await validate(`<p class="${cls}">x</p>`), RULE);

      expect(message.expected).toBeUndefined();
      expect(message.message).toBe(`"${cls}" is not a USWDS class.`);
    },
  );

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

  it.each([
    { cls: "margin-top-2", message: undefined },
    { cls: "tablet:padding-x-4", message: undefined },
    { cls: "hover:text-underline", message: undefined },
    { cls: "my-card", message: undefined },
    {
      cls: "margin-top-12",
      message: '"margin-top-12" is not a USWDS utility class. Did you mean "margin-top-10"?',
    },
    {
      cls: "tablet:padding-x-04",
      message:
        '"tablet:padding-x-04" is not a USWDS utility class. Did you mean "tablet:padding-x-05"?',
    },
  ])("treats utility-like class $cls", async ({ cls, message }) => {
    const report = await validate(`<p class="${cls}">x</p>`);

    expect(report.messages).toEqual(
      message ? [expect.objectContaining({ ruleId: RULE, severity: "warning", message })] : [],
    );
  });

  it.each([
    "widescreen:padding-x-4",
    "focus:text-underline",
    "tablet:widescreen:margin-top-2",
    "card:margin-top-2",
  ])("does not claim %s is invalid when only its variant prefix is disabled", async (cls) => {
    const report = await validate(`<p class="${cls}">x</p>`);

    expect(report.messages).toEqual([]);
  });

  it("flags a missing base utility behind a disabled variant prefix", async () => {
    const report = await validate('<p class="widescreen:margin-top-12">x</p>');

    expect(report.messages).toEqual([
      expect.objectContaining({
        ruleId: RULE,
        severity: "warning",
        message:
          '"widescreen:margin-top-12" is not a USWDS utility class: "margin-top-12" does not exist. Did you mean "widescreen:margin-top-10"?',
        expected: "widescreen:margin-top-10",
      }),
    ]);
  });

  it.each([
    { cls: "text-muted", unknownClasses: undefined, warns: false },
    { cls: "text-muted", unknownClasses: "ignore", warns: false },
    { cls: "text-muted", unknownClasses: "warn", warns: true },
    { cls: "flex-center", unknownClasses: "ignore", warns: false },
    { cls: "margin-top-12", unknownClasses: "ignore", warns: true },
  ])(
    "reports $cls as a project class only with unknownClasses $unknownClasses: $warns",
    async ({ cls, unknownClasses, warns }) => {
      const report = await validateWith(`<p class="${cls}">x</p>`, {
        [RULE]: unknownClasses ? ["error", { unknownClasses }] : "error",
      });

      expect(report.messages.length > 0).toBe(warns);
    },
  );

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
