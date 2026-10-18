import { describe, it, expect } from "vitest";
import { validate } from "../../index.js";

describe("uswds/unverified-component", () => {
  it.each([
    ["usa-banner", "USWDS web components (uswds-elements) are out of scope"],
    ["my-widget", "isn't validated"],
  ])("reports <%s> as info and nothing else", async (tag, text) => {
    const report = await validate(`<${tag} label="x"><span>Hi</span></${tag}>`);

    expect(report.valid).toBe(true);
    expect(report.messages).toEqual([
      expect.objectContaining({
        ruleId: "uswds/unverified-component",
        severity: "info",
        line: 1,
        column: 2,
        message: expect.stringContaining(text),
      }),
    ]);
  });

  it("ignores ordinary elements", async () => {
    expect((await validate('<p class="usa-intro">x</p>')).messages).toEqual([]);
  });
});

describe("format: auto", () => {
  it("validates Lit source as Lit", async () => {
    const report = await validate('import { html } from "lit";\nhtml`<p class="usa-zzz"></p>`;', {
      format: "auto",
    });

    expect(report.format).toBe("lit");
    expect(report.messages).toEqual([
      expect.objectContaining({ ruleId: "uswds/class-known", line: 2 }),
    ]);
  });

  it("notes the assumed format for ambiguous input", async () => {
    const report = await validate('import { html } from "lit";\n<p>x</p>', { format: "auto" });

    expect(report.format).toBe("html");
    expect(report.messages).toContainEqual(
      expect.objectContaining({
        ruleId: "uswds/format",
        severity: "info",
        message: expect.stringContaining("html"),
      }),
    );
  });
});
