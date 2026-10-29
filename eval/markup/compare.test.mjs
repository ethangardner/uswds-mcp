import { describe, expect, it } from "vitest";
import { bootstrapDiff, summarize } from "./compare.mjs";

/** A run with `n` defects of the given category and `called` tool calls. */
const run = (prompt, trial, n, { category = "class", called = false } = {}) => ({
  prompt,
  trial,
  labels: Array.from({ length: n }, () => ({ line: 1, category })),
  toolCalls: called ? { mcp__uswds_mcp__get_component_markup: 1 } : {},
});

describe("summarize", () => {
  it("counts defects per sample, samples with a defect, categories, and tool adoption", () => {
    const runs = [
      run("a", 1, 2, { category: "aria", called: true }),
      run("a", 2, 0, { called: true }),
      run("b", 1, 1),
      run("b", 2, 0),
    ];

    expect(summarize(runs, "get_component_markup")).toEqual({
      samples: 4,
      defects: 3,
      perSample: 0.75,
      withDefect: 2,
      categories: { aria: 2, class: 1 },
      calledTool: 2,
    });
  });
});

describe("bootstrapDiff", () => {
  const control = [run("a", 1, 2), run("a", 2, 2), run("b", 1, 2), run("b", 2, 2)];
  const treatment = [run("a", 1, 0), run("a", 2, 0), run("b", 1, 0), run("b", 2, 0)];

  it("reports the treatment minus control mean and an interval that contains it", () => {
    const { diff, low, high } = bootstrapDiff(control, treatment, { iterations: 500, seed: 1 });

    expect(diff).toBe(-2);
    expect(low).toBeLessThanOrEqual(diff);
    expect(high).toBeGreaterThanOrEqual(diff);
  });

  it("is repeatable for a seed", () => {
    const a = bootstrapDiff(control, treatment, { iterations: 200, seed: 7 });
    const b = bootstrapDiff(control, treatment, { iterations: 200, seed: 7 });

    expect(a).toEqual(b);
  });

  it("resamples whole prompts, so repeated trials of one prompt do not narrow the interval", () => {
    const uneven = [run("a", 1, 4), run("a", 2, 4), run("b", 1, 0), run("b", 2, 0)];
    const none = [run("a", 1, 0), run("a", 2, 0), run("b", 1, 0), run("b", 2, 0)];

    const { low, high } = bootstrapDiff(uneven, none, { iterations: 1000, seed: 3 });

    // Resampling prompts a and b gives means of -4, -2 or 0, never the unclustered -2 +- small.
    expect([low, high]).toEqual([-4, 0]);
  });
});
