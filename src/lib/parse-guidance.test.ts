import { describe, it, expect } from "vitest";
import { parseGuidance } from "./parse-guidance.js";

function doDontBlock(tag: "do" | "dont", items: string[]): string {
  return [
    `<div class="do-dont__${tag}">`,
    `<h4 class="do-dont__heading">What to ${tag}</h4>`,
    `<div class="do-dont__content">`,
    "<ul>",
    ...items.map((item) => `<li>${item}</li>`),
    "</ul>",
    "</div>",
    "</div>",
  ].join("\n");
}

describe("parseGuidance — do/don't class matching", () => {
  it.each([
    ["a do-only block", doDontBlock("do", ["Do this."]), ["Do this."], []],
    ["a don't-only block", doDontBlock("dont", ["Don't do this."]), [], ["Don't do this."]],
    [
      "a block with both",
      doDontBlock("do", ["Do this."]) + doDontBlock("dont", ["Don't do this."]),
      ["Do this."],
      ["Don't do this."],
    ],
  ])("%s: no item appears in both dos and donts", (_label, html, expectedDos, expectedDonts) => {
    const { dos, donts } = parseGuidance(html);

    expect(dos).toEqual(expectedDos);
    expect(donts).toEqual(expectedDonts);
    expect(dos.filter((d) => donts.includes(d))).toEqual([]);
  });
});

describe("parseGuidance — condition sentence boundaries", () => {
  const conditionOf = (item: string) =>
    parseGuidance(doDontBlock("do", [item])).conditionalGuidance[0]?.condition;

  it.each([
    [
      "an abbreviation (U.S.) after 'if your program'",
      "If your program does not serve the armed forces or U.S. territories, you may want to provide links.",
      "does not serve the armed forces or U.S. territories",
    ],
    [
      "an abbreviation (U.S.) after 'unless'",
      "Do not ask for a state unless you use the U.S. Postal Service. Keep the form short.",
      "you use the U.S. Postal Service",
    ],
    [
      "a domain (.gov)",
      "Do not restrict top-level domains for email address unless your use case is very specific, for example, only .gov or .mil addresses.",
      "your use case is very specific, for example, only .gov or .mil addresses",
    ],
    [
      "a lowercase word after a period (not a sentence end)",
      "Do not ask unless you need it. then ask",
      "you need it. then ask",
    ],
    [
      "a state-list phrase that must not run across sentences",
      "Ask the user if needed. The state is not included in the list.",
      undefined,
    ],
  ])("captures a condition containing %s", (_label, item, expected) => {
    expect(conditionOf(item)).toBe(expected);
  });

  it("ends a condition at a period followed by closing markdown markup (real email-address line)", () => {
    const markdown =
      "## Considerations\n- **Do not require users to re-enter their email address, unless you have a good reason for doing so.** If you're collecting email addresses, verify them.";

    const [item] = parseGuidance(markdown).conditionalGuidance;

    expect(item.condition).toBe("you have a good reason for doing so");
  });
});
