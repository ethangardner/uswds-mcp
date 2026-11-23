import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { parseGuidance } from "./parse-guidance.js";
import { SITE_ROOT } from "../config.js";
import { loadAllContent } from "../loaders/index.js";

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

  it("does not match do-dont__dont as a do-dont__do block (class substring collision)", () => {
    const html = doDontBlock("dont", ["Don't restrict top-level domains."]);
    const { dos, donts } = parseGuidance(html);

    expect(dos).toEqual([]);
    expect(donts).toEqual(["Don't restrict top-level domains."]);
  });
});

describe("parseGuidance — condition sentence boundaries", () => {
  it("captures a condition containing an abbreviation (U.S.) whole", () => {
    const html = doDontBlock("do", [
      "If your program does not serve the armed forces or U.S. territories, " +
        "you may want to provide links to related resources.",
    ]);

    const [item] = parseGuidance(html).conditionalGuidance;

    expect(item.condition).toBe("does not serve the armed forces or U.S. territories");
  });

  it("captures a condition containing a domain (.gov) whole", () => {
    const html = doDontBlock("do", [
      "Do not restrict top-level domains for email address unless your use case is very " +
        "specific, for example, only .gov or .mil addresses.",
    ]);

    const [item] = parseGuidance(html).conditionalGuidance;

    expect(item.condition).toBe(
      "your use case is very specific, for example, only .gov or .mil addresses.",
    );
  });
});

const hasRealData = existsSync(SITE_ROOT);

describe.skipIf(!hasRealData)("parseGuidance — real USWDS pattern data", () => {
  it("no item is in both dos and donts across every pattern", async () => {
    const store = await loadAllContent();
    const offenders: string[] = [];

    for (const [slug, pattern] of store.patterns) {
      const overlap = pattern.dos.filter((d) => pattern.donts.includes(d));
      if (overlap.length > 0) offenders.push(`${slug}: ${overlap.join(", ")}`);
    }

    expect(offenders).toEqual([]);
  });
});
