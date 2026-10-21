import { describe, it, expect } from "vitest";
import { categoryOf, pairLabels, score } from "./eval-markup.js";

const msg = (ruleId: string, line: number, severity = "error") => ({
  ruleId,
  line,
  severity,
  message: ruleId,
});
const label = (category: string, line: number) => ({ category, line, description: category });

describe("categoryOf", () => {
  it.each([
    ["uswds/class-known", "class"],
    ["uswds/component-structure", "structure"],
    ["uswds/js-generated-markup", "js-generated"],
    ["no-redundant-role", "role"],
    ["aria-label-misuse", "aria"],
    ["unique-landmark", "landmark"],
    ["no-dup-id", "html"],
  ])("maps %s to %s", (ruleId, category) => {
    expect(categoryOf(ruleId)).toBe(category);
  });
});

describe("score", () => {
  it("matches by line ±1 and category, counting each label and message at most once", () => {
    const result = score({
      a: {
        labels: [label("class", 3), label("role", 10), label("bem", 20)],
        messages: [
          msg("uswds/class-known", 4),
          msg("uswds/class-known", 4),
          msg("uswds/role-contract", 12),
          msg("uswds/bem-structure", 20, "info"),
        ],
      },
    });

    expect(result.overall).toEqual({ tp: 1, fp: 2, fn: 2 });
    expect(result.falsePositives.map((f) => f.line)).toEqual([4, 12]);
    expect(result.falseNegatives.map((f) => f.line)).toEqual([10, 20]);
    expect(result.byCategory.class).toEqual({ tp: 1, fp: 1, fn: 0 });
  });

  it("matches inside a multi-line start tag only outside strict mode", () => {
    const text = '<p>\n<button\n  type="button"\n  class="usa-zzz"\n>x</button>';
    const sample = {
      a: { labels: [label("class", 2)], messages: [msg("uswds/class-known", 4)], text },
    };

    expect(score(sample).overall.tp).toBe(1);
    expect(score(sample, undefined, { strict: true }).overall.tp).toBe(0);
  });

  it("notes a line match whose category differs", () => {
    const result = score({
      a: { labels: [label("structure", 5)], messages: [msg("uswds/aria-contract", 5)] },
    });

    expect(result.nearMisses).toEqual([
      expect.objectContaining({
        sample: "a",
        line: 5,
        labelCategory: "structure",
        ruleId: "uswds/aria-contract",
      }),
    ]);
  });
});

describe("score with an unterminated start tag", () => {
  it("bounds the start-tag scan so a label doesn't claim distant messages", () => {
    const text = `<p class="${"x".repeat(5)}"\n${"  data-x\n".repeat(60)}>`;
    const sample = {
      a: { labels: [label("class", 1)], messages: [msg("uswds/class-known", 40)], text },
    };

    expect(score(sample).overall).toEqual({ tp: 0, fp: 1, fn: 1 });
  });
});

describe("pairLabels", () => {
  const labels = { a: [label("class", 1)], b: [] };

  it("returns each sample's labels, including an explicit empty list", () => {
    expect(pairLabels(["a", "b"], labels)).toEqual({ a: labels.a, b: [] });
  });

  it.each([
    [["a", "b", "c"], /no label entry.*\bc\b/s],
    [["a"], /no sample.*\bb\b/s],
  ])("fails loudly for %j", (ids, error) => {
    expect(() => pairLabels(ids, labels)).toThrow(error);
  });
});
