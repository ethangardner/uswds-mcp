import { describe, it, expect } from "vitest";
import { validate } from "../index.js";

const uswds = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId.startsWith("uswds/"));

describe("form control specs", () => {
  it("requires the checkbox input before its label (USWDS styles it with a sibling selector)", async () => {
    const html =
      '<div class="usa-checkbox">\n<label class="usa-checkbox__label" for="c">C</label>\n<input class="usa-checkbox__input" id="c" type="checkbox" name="c" value="1">\n</div>';

    expect(await uswds(html)).toEqual([
      expect.objectContaining({
        ruleId: "uswds/component-structure",
        line: 2,
        part: "label",
        message: '"usa-checkbox__label" must come right after its "usa-checkbox__input".',
      }),
    ]);
  });

  it("requires an error input to reference its error message, among other ids", async () => {
    const group = (describedby: string) =>
      '<div class="usa-form-group usa-form-group--error">' +
      '<label class="usa-label usa-label--error" for="e">E</label>' +
      '<span class="usa-hint" id="e-hint">Hint</span>' +
      '<span class="usa-error-message" id="e-error">Error</span>' +
      `<input class="usa-input usa-input--error" id="e" name="e" type="text" aria-describedby="${describedby}">` +
      "</div>";

    expect(await uswds(group("e-hint e-error"))).toEqual([]);
    expect(await uswds(group("e-hint"))).toEqual([
      expect.objectContaining({ ruleId: "uswds/idref", component: "form", part: "errorInput" }),
    ]);
  });

  it("requires the radio label's for to name its input", async () => {
    const html =
      '<div class="usa-radio"><input class="usa-radio__input" id="r" type="radio" name="r" value="1"><label class="usa-radio__label">R</label></div>';

    expect(await uswds(html)).toEqual([
      expect.objectContaining({ part: "label", message: expect.stringContaining("for") }),
    ]);
  });

  it.each(["textarea", "select"])(
    "accepts the error modifier on a <%s>, as USWDS's usa-input--error styles it",
    async (tag) => {
      const html =
        '<div class="usa-form-group usa-form-group--error">' +
        '<label class="usa-label usa-label--error" for="e">E</label>' +
        '<span class="usa-error-message" id="e-error">Error</span>' +
        `<${tag} class="usa-${tag} usa-input--error" id="e" name="e" aria-describedby="e-error"></${tag}>` +
        "</div>";

      // uswds/bem-structure separately flags the modifier without usa-input; this spec is not its owner.
      const messages = await uswds(html);
      expect(messages.filter((m) => m.ruleId !== "uswds/bem-structure")).toEqual([]);
    },
  );

  it("checks an error message once, not once per spec that declares it", async () => {
    const html = '<span class="usa-error-message">Error</span>';

    expect(await uswds(html)).toHaveLength(1);
  });

  it.each([
    ["error label", '<label class="usa-label usa-label--error" for="e">E</label><input id="e">'],
    ["error message", '<p><span class="usa-error-message" id="e-error">Error</span></p>'],
  ])("does not require the %s to be a direct child of the error group", async (_, inner) => {
    const html = `<div class="usa-form-group usa-form-group--error"><div>${inner}</div></div>`;

    expect(await uswds(html)).toEqual([]);
  });

  it.each([
    ["a wrapped input", '<label class="usa-label">Name <input type="text" name="n"></label>', 0],
    ["a label with no control", '<label class="usa-label">Name</label>', 1],
    ["a sibling control", '<label class="usa-label">Name</label><input type="text" name="n">', 1],
  ])("requires for on a usa-label only when it wraps no control: %s", async (_, html, count) => {
    expect(await uswds(html)).toHaveLength(count);
  });
});
