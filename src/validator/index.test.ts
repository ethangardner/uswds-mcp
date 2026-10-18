import { describe, it, expect } from "vitest";
import { compareMessages, validate } from "./index.js";
import type { Message } from "./report.js";
import { ReportSchema } from "./report.js";

describe("validate", () => {
  it.each([
    {
      name: "duplicate id",
      source: '<div id="a"></div>\n<p id="a">x</p>',
      ruleId: "no-dup-id",
      line: 2,
    },
    {
      name: "div with role=button",
      source: '<div role="button" tabindex="0">Go</div>',
      ruleId: "prefer-native-element",
      line: 1,
    },
    {
      name: "input without a label",
      source: '<input class="usa-input" type="text" name="x">',
      ruleId: "input-missing-label",
      line: 1,
    },
  ])("reports $ruleId for $name", async ({ source, ruleId, line }) => {
    const report = await validate(source);

    expect(report.valid).toBe(false);
    expect(report.messages).toContainEqual(
      expect.objectContaining({ ruleId, severity: "error", line }),
    );
  });

  it("returns a valid, empty report for correct markup", async () => {
    const report = await validate(
      '<button class="usa-button" type="button">Save</button>\n<p class="usa-intro">Hi</p>',
    );

    expect(report).toEqual({
      valid: true,
      uswdsVersion: "v3.14.0",
      format: "html",
      summary: { errors: 0, warnings: 0, info: 0 },
      messages: [],
    });
  });

  it.each([
    ["trailing whitespace", '<p class="usa-intro">x</p>   '],
    ["self-closed void element", '<img src="a.png" alt="A"/>'],
    [
      "region role on a summary box",
      '<div class="usa-summary-box" role="region" aria-labelledby="h"><div class="usa-summary-box__body">' +
        '<h3 class="usa-summary-box__heading" id="h">Key</h3></div></div>',
    ],
    ["redundant img role on an img", '<img src="a.svg" role="img" alt="Logo">'],
    [
      "checkbox group sharing a name",
      '<label><input type="checkbox" name="c" value="1"> 1</label>' +
        '<label><input type="checkbox" name="c" value="2"> 2</label>',
    ],
  ])("does not flag USWDS conventions: %s", async (_name, source) => {
    expect((await validate(source)).messages).toEqual([]);
  });

  it("reports end positions that span the offending token", async () => {
    const report = await validate('<div id="a"></div>\n<p id="a">x</p>');
    const dup = report.messages.find((m) => m.ruleId === "no-dup-id");

    expect(dup).toMatchObject({ line: 2, column: 8, endLine: 2, endColumn: 9 });
  });

  it("requires a doctype only when fragment is false", async () => {
    const doc = '<html lang="en"><head><title>T</title></head><body><p>x</p></body></html>';

    expect((await validate(doc)).messages).toEqual([]);
    expect((await validate(doc, { fragment: false })).messages).toContainEqual(
      expect.objectContaining({ ruleId: "missing-doctype" }),
    );
  });

  it("sorts messages by line, column, ruleId, then message", async () => {
    const report = await validate(
      '<p id="a">x</p><div role="button" id="a">y</div>\n<input type="text">',
    );
    const keys = report.messages.map((m) => [m.line, m.column, m.ruleId, m.message]);

    expect(keys).toEqual(
      [...keys].sort(
        (a, b) =>
          (a[0] as number) - (b[0] as number) ||
          (a[1] as number) - (b[1] as number) ||
          String(a[2]).localeCompare(String(b[2])) ||
          String(a[3]).localeCompare(String(b[3])),
      ),
    );
    expect(report.summary.errors).toBe(report.messages.length);
  });

  it("is deterministic across calls", async () => {
    const source = '<div id="a"></div><div id="a" role="button">x</div>';

    expect(JSON.stringify(await validate(source))).toBe(JSON.stringify(await validate(source)));
  });

  it.each(["<p>ok</p>", '<div id="a"></div><div id="a"></div>', "<input>"])(
    "produces a report satisfying ReportSchema for %s",
    async (source) => {
      expect(ReportSchema.safeParse(await validate(source)).success).toBe(true);
    },
  );
});

describe("compareMessages", () => {
  const at = (ruleId: string, message: string): Message => ({
    ruleId,
    severity: "error",
    message,
    line: 1,
    column: 1,
    endLine: 1,
    endColumn: 2,
  });

  // localeCompare orders "a" before "B" (and "é" before "z"); code-unit order does not.
  it.each([
    ["B", "a"],
    ["z", "é"],
  ])("orders ruleId %s before %s by code unit, not locale", (first, second) => {
    expect(compareMessages(at(first, "m"), at(second, "m"))).toBeLessThan(0);
  });

  it.each([
    ["B", "a"],
    ["z", "é"],
  ])("orders message %s before %s by code unit, not locale", (first, second) => {
    expect(compareMessages(at("r", first), at("r", second))).toBeLessThan(0);
  });
});
