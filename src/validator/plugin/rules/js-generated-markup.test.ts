import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";
import { expectRule } from "../../test-helpers/expect.js";
import { goldenCases } from "../../test-helpers/golden.js";
import { mutate } from "../../test-helpers/mutate.js";

const RULE = "uswds/js-generated-markup";
const only = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === RULE);

describe(RULE, () => {
  it("warns on a hand-written JS-generated part, pointing at the source markup", async () => {
    const [message] = await only(
      '<div class="usa-combo-box">\n  <input class="usa-combo-box__input" type="text" aria-label="x">\n</div>',
    );

    expect(message).toMatchObject({
      severity: "warning",
      line: 2,
      component: "combo-box",
      docsUrl: "https://designsystem.digital.gov/components/combo-box/",
      source: expect.stringMatching(/^packages\/usa-combo-box\/src\/index\.js:\d+$/),
      message:
        '"usa-combo-box__input" is created by USWDS JavaScript (usa-combo-box). Write the source markup in `expected` and let USWDS JavaScript build the rest.',
      expected: expect.stringMatching(/<select\s+class="usa-select"/),
    });
  });

  it.each([
    ["a state class JS toggles", '<div class="usa-combo-box usa-combo-box--pristine"></div>'],
    ["a body state class", '<body class="usa-js-mobile-nav--active"></body>'],
  ])("warns on %s", async (_name, html) => {
    expect(await only(html)).toEqual([expect.objectContaining({ severity: "warning" })]);
  });

  it.each([
    [
      "source markup",
      '<div class="usa-combo-box"><select class="usa-select" id="s" name="s"></select></div>',
    ],
    ["a class JS only queries", '<div class="usa-language"></div>'],
    [
      "an inherited Object property name",
      '<div class="constructor toString hasOwnProperty"></div>',
    ],
  ])("allows %s", async (_name, html) => {
    expect(await only(html)).toEqual([]);
  });
});

describe(`${RULE} mutation: addJsOnlyMarkup`, () => {
  const rows = goldenCases()
    .filter((g) => g.id.startsWith("usa-combo-box/"))
    .map(({ id, html }) => ({
      id,
      mutated: mutate(html, {
        type: "addJsOnlyMarkup",
        cls: "usa-combo-box",
        markup: '<input class="usa-combo-box__input" type="text">',
      })!,
    }));

  it.each(rows)("$id: warns on the injected line", async ({ mutated }) => {
    expectRule(await validate(mutated.html), RULE, { line: mutated.line });
  });

  it("has combo box golden renders to mutate", () => {
    expect(rows.length).toBeGreaterThan(0);
  });
});
