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
});
