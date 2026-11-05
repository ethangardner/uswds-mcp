import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertComplete, bootstrapDiff, loadRuns, summarize } from "./compare.mjs";
import { sampleHash } from "./labels.mjs";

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

describe("loadRuns", () => {
  const roots = [];
  afterEach(() => roots.splice(0).forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

  /** Writes one control sample and, unless `labels` is null, its labels bound to `labeledHtml`. */
  function fixture({ html = "<p>a</p>", labeledHtml = html, labels = [] } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "compare-test-"));
    roots.push(root);
    const put = (rel, data) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(
        path.join(root, rel),
        typeof data === "string" ? data : JSON.stringify(data),
      );
    };
    put("samples/control/t1/h01.html", html);
    put("samples/control/t1/index.json", { h01: { file: "h01.html", toolCalls: {} } });
    put(
      "labels/control/t1.json",
      labels === null ? {} : { h01: { sha256: sampleHash(labeledHtml), labels } },
    );
    return root;
  }

  it("joins a sample to the labels made for its current content", () => {
    const labels = [{ line: 1, category: "class" }];

    expect(loadRuns("control", fixture({ labels }))).toEqual([
      { prompt: "h01", trial: 1, labels, toolCalls: {} },
    ]);
  });

  it("throws on a sample with no labels, so it is never counted as clean", () => {
    expect(() => loadRuns("control", fixture({ labels: null }))).toThrow(/h01 has no labels/);
  });

  it("throws when the sample changed after it was labeled", () => {
    const root = fixture({ html: "<p>regenerated</p>", labeledHtml: "<p>a</p>" });

    expect(() => loadRuns("control", root)).toThrow(/h01.*changed since it was labeled/);
  });
});

describe("assertComplete", () => {
  const grid = (prompts, trials) => prompts.flatMap((p) => trials.map((t) => run(p, t, 0)));
  const full = grid(["a", "b"], [1, 2]);

  it("accepts two conditions that cover the same prompts and trials", () => {
    expect(() => assertComplete(full, grid(["a", "b"], [1, 2]), ["a", "b"], 2)).not.toThrow();
  });

  it.each([
    ["a missing sample", grid(["a", "b"], [1, 2]).slice(1), /treatment.*3 samples.*expected 4/],
    ["a prompt the other arm lacks", grid(["a", "c"], [1, 2]), /treatment.*b/],
    ["a duplicated sample", [...grid(["a", "b"], [1, 2]).slice(1), run("a", 2, 0)], /treatment.*a/],
  ])("throws on %s", (_what, treatment, message) => {
    expect(() => assertComplete(full, treatment, ["a", "b"], 2)).toThrow(message);
  });
});
