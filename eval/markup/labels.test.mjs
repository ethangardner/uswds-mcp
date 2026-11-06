import { describe, expect, it } from "vitest";
import { extractGuide, parseLabels, sampleHash } from "./labels.mjs";

const label = { line: 3, category: "class", description: "d", expected: "e" };

describe("parseLabels", () => {
  it.each([
    ["an empty array", "[]", []],
    ["a bare array", JSON.stringify([label]), [label]],
    ["a fenced array", "```json\n" + JSON.stringify([label]) + "\n```", [label]],
  ])("accepts %s", (_what, reply, expected) => {
    expect(parseLabels(reply, 10)).toEqual(expected);
  });

  it.each([
    ["prose around the array", `Here you go: ${JSON.stringify([label])} Hope that helps [1]`],
    ["an object", JSON.stringify({ labels: [label] })],
    ["a non-integer line", JSON.stringify([{ ...label, line: "3" }])],
    ["a line before the first", JSON.stringify([{ ...label, line: 0 }])],
    ["a category the guide doesn't define", JSON.stringify([{ ...label, category: "nope" }])],
    ["a non-object element", JSON.stringify(["class"])],
    ["no JSON at all", "no defects"],
    ["a line past the end of the sample", JSON.stringify([{ ...label, line: 11 }])],
  ])("rejects %s", (_what, reply) => {
    expect(() => parseLabels(reply, 10)).toThrow();
  });
});

describe("extractGuide", () => {
  it("returns the labeling guide through the heading that follows it", () => {
    const readme = "# T\n## Labeling guide\nrules\n## Method\nother";

    expect(extractGuide(readme)).toBe("## Labeling guide\nrules\n");
  });

  it.each(["# T\n## Method\nother", "# T\n## Labeling guide\nrules"])(
    "throws when a heading is missing: %j",
    (readme) => {
      expect(() => extractGuide(readme)).toThrow(/Labeling guide|Method/);
    },
  );
});

describe("sampleHash", () => {
  it("is stable for the same text and differs when it changes", () => {
    expect(sampleHash("<p>a</p>")).toBe(sampleHash("<p>a</p>"));
    expect(sampleHash("<p>a</p>")).not.toBe(sampleHash("<p>b</p>"));
    expect(sampleHash("")).toMatch(/^[0-9a-f]{64}$/);
  });
});
