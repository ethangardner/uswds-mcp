import { describe, it, expect } from "vitest";
import { validateMarkupTool } from "./validate-markup.js";
import { ReportSchema } from "../validator/report.js";
import type { ContentStore } from "../types.js";

const store = {} as ContentStore;
const call = (args: unknown) => validateMarkupTool.handler(args, store);

describe("validate_markup", () => {
  it("describes what format auto picks, matching the detection rules", () => {
    const description = validateMarkupTool.inputSchema.properties.format.description;
    expect(description).toMatch(/"auto".*imports lit.*html`` tag.*lit.*anything else as HTML/is);
  });

  it("returns a valid report as structuredContent and JSON text", async () => {
    const result = await call({ markup: '<button class="usa-button" type="button">Go</button>' });

    expect(result.isError).toBeUndefined();
    expect(ReportSchema.parse(result.structuredContent)).toMatchObject({ valid: true });
    expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
  });

  it("reports invalid markup with its ruleId", async () => {
    const result = await call({ markup: '<p id="a">x</p><p id="a">y</p>', format: "auto" });

    expect(result.structuredContent).toMatchObject({
      valid: false,
      messages: [expect.objectContaining({ ruleId: "no-dup-id" })],
    });
  });

  it("validates Lit source with positions in the file", async () => {
    const markup = 'import { html } from "lit";\nexport const t = html`<p class="usa-zzz">x</p>`;';
    const result = await call({ markup, format: "lit" });

    expect(result.structuredContent).toMatchObject({
      format: "lit",
      messages: [expect.objectContaining({ ruleId: "uswds/class-known", line: 2, column: 33 })],
    });
  });

  it.each([{}, { markup: 3 }, { markup: "<p>x</p>", format: "jsx" }])(
    "returns isError for bad arguments %j",
    async (args) => {
      expect((await call(args)).isError).toBe(true);
    },
  );

  it("declares an object outputSchema for the report", () => {
    expect(validateMarkupTool.outputSchema).toMatchObject({
      type: "object",
      required: expect.arrayContaining(["valid", "messages"]),
    });
  });
});
