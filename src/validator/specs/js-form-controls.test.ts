import { describe, it, expect } from "vitest";
import { validate } from "../index.js";
import { loadReferenceData } from "../data.js";
import { loadSpecs } from "./index.js";
import { specGoldenCases } from "../test-helpers/spec-cases.js";

const structure = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === "uswds/component-structure");

describe("JS-enhanced form control specs", () => {
  it("never declare a part whose class USWDS JavaScript generates", () => {
    const generated = loadReferenceData().jsGenerated.classes;
    const conflicts = loadSpecs().flatMap((s) =>
      Object.values(s.parts)
        .filter((p) => p.class in generated)
        .map((p) => `${s.component}: ${p.class}`),
    );

    expect(conflicts).toEqual([]);
  });

  it.each([
    { component: "combo-box", drop: /<select[\s\S]*?<\/select>/, selector: '"select"' },
    { component: "date-picker", drop: /<input[\s\S]*?>/, selector: '"input"' },
    { component: "time-picker", drop: /<input[\s\S]*?>/, selector: '"input"' },
    {
      component: "date-range-picker",
      drop: /<div class="usa-date-picker"[\s\S]*?<\/div>/,
      selector: '2 ".usa-date-picker" elements',
    },
  ])("$component errors without the element its JavaScript requires", async (c) => {
    const [golden] = specGoldenCases(`usa-${c.component}`);
    const messages = await structure(golden.html.replace(c.drop, ""));

    expect(messages).toContainEqual(
      expect.objectContaining({
        component: c.component,
        message: expect.stringContaining(
          `must contain ${c.selector.startsWith("2") ? c.selector : `a ${c.selector}`}. USWDS JavaScript throws`,
        ),
      }),
    );
  });

  it("requires the show-password button to name the fields it controls", async () => {
    expect(
      await validate('<button type="button" class="usa-show-password">Show</button>'),
    ).toMatchObject({
      messages: [expect.objectContaining({ ruleId: "uswds/aria-contract", part: "root" })],
    });
  });
});
