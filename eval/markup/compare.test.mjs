import fs from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { writeTree } from "../../src/lib/test-support/file-tree.ts";
import { assertComplete, bootstrapDiff, loadRuns, signTest, summarize } from "./compare.mjs";
import { sampleHash } from "./labels.mjs";

/** A run with `n` defects of the given category and `called` tool calls. */
const run = (prompt, trial, n, { category = "class", called = false } = {}) => ({
  prompt,
  trial,
  labels: Array.from({ length: n }, () => ({ line: 1, category })),
  toolCalls: called ? { mcp__uswds_mcp__get_component_markup: 1 } : {},
});

/** One run per prompt and trial, each with `n` defects. */
const grid = (prompts, trials, n = 0) => prompts.flatMap((p) => trials.map((t) => run(p, t, n)));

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
  const control = grid(["a", "b"], [1, 2], 2);
  const treatment = grid(["a", "b"], [1, 2]);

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
    const uneven = [...grid(["a"], [1, 2], 4), ...grid(["b"], [1, 2])];

    const { low, high } = bootstrapDiff(uneven, treatment, { iterations: 1000, seed: 3 });

    // Resampling prompts a and b gives means of -4, -2 or 0, never the unclustered -2 +- small.
    expect([low, high]).toEqual([-4, 0]);
  });

  it("can bootstrap the share of samples with a defect instead of the defect count", () => {
    const { diff } = bootstrapDiff(control, treatment, {
      iterations: 100,
      perRun: (r) => Number(r.labels.length > 0),
    });

    expect(diff).toBe(-1);
  });
});

describe("signTest", () => {
  /** `improved` prompts lose a defect, `worsened` gain one, `tied` stay at one. */
  const arms = (improved, worsened, tied) => {
    // [prompt-id prefix, how many prompts, control defects, treatment defects]
    const groups = [
      ["i", improved, 1, 0],
      ["w", worsened, 0, 1],
      ["t", tied, 1, 1],
    ];
    const side = (column) =>
      groups.flatMap((g) =>
        grid(
          Array.from({ length: g[1] }, (_, i) => `${g[0]}${i}`),
          [1],
          g[column],
        ),
      );
    return { control: side(2), treatment: side(3) };
  };

  it("counts prompts that improved, worsened, or tied, by mean defects across trials", () => {
    const { control, treatment } = arms(3, 1, 2);

    expect(signTest(control, treatment)).toMatchObject({ improved: 3, worsened: 1, tied: 2 });
  });

  it.each([
    [15, 2, 13, 0.002349],
    [5, 5, 0, 1],
    [0, 0, 4, 1],
  ])("gives a two-sided exact p for %i improved, %i worsened (ties dropped)", (i, w, t, p) => {
    const { control, treatment } = arms(i, w, t);

    expect(signTest(control, treatment).p).toBeCloseTo(p, 5);
  });
});

describe("loadRuns", () => {
  const roots = [];
  afterEach(() => roots.splice(0).forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

  /** Writes one control sample and, unless `labels` is null, its labels bound to `labeledHtml`. */
  async function fixture({ html = "<p>a</p>", labeledHtml = html, labels = [] } = {}) {
    const root = await writeTree({
      "samples/control/t1/h01.html": html,
      "samples/control/t1/index.json": JSON.stringify({ h01: { file: "h01.html", toolCalls: {} } }),
      "labels/control/t1.json": JSON.stringify(
        labels === null ? {} : { h01: { sha256: sampleHash(labeledHtml), labels } },
      ),
    });
    roots.push(root);
    return root;
  }

  it("joins a sample to the labels made for its current content", async () => {
    const labels = [{ line: 1, category: "class" }];

    expect(loadRuns("control", await fixture({ labels }))).toEqual([
      { prompt: "h01", trial: 1, labels, toolCalls: {} },
    ]);
  });

  it("throws on a sample with no labels, so it is never counted as clean", async () => {
    const root = await fixture({ labels: null });

    expect(() => loadRuns("control", root)).toThrow(/h01 has no labels/);
  });

  it("throws when the sample changed after it was labeled", async () => {
    const root = await fixture({ html: "<p>regenerated</p>", labeledHtml: "<p>a</p>" });

    expect(() => loadRuns("control", root)).toThrow(/h01.*changed since it was labeled/);
  });
});

describe("assertComplete", () => {
  const full = grid(["a", "b"], [1, 2]);
  const check = (treatment) => () => assertComplete({ control: full, treatment }, ["a", "b"], 2);

  it("accepts two conditions that cover the same prompts and trials", () => {
    expect(check(grid(["a", "b"], [1, 2]))).not.toThrow();
  });

  it.each([
    ["a missing sample", full.slice(1), /treatment.*3 samples.*expected 4.*missing: a\/t1/],
    ["a prompt the other arm lacks", grid(["a", "c"], [1, 2]), /treatment.*missing: b\/t1/],
    ["a duplicated sample", [...full.slice(1), run("a", 2, 0)], /treatment.*duplicated: a\/t2/],
  ])("throws on %s", (_what, treatment, message) => {
    expect(check(treatment)).toThrow(message);
  });
});
