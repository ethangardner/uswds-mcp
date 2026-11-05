// Compares defects per sample between the two conditions in samples/ and labels/.
// Usage: node eval/markup/compare.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonOrEmpty } from "./headless.mjs";
import { sampleHash } from "./labels.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL = "get_component_markup";
const TRIALS = 3;

/**
 * @typedef {{ prompt: string, trial: number, labels: { line: number, category: string }[], toolCalls: Record<string, number> }} Run
 */

/**
 * Reads every labeled run of one condition.
 * @param {string} arm `control` or `treatment`
 * @param {string} [root] directory holding `samples/` and `labels/`
 * @returns {Run[]}
 * @throws if a sample has no label entry, so an unlabeled sample is never counted as clean, or if
 *   it changed after it was labeled, so labels for old markup are never applied to new markup
 */
export function loadRuns(arm, root = here) {
  const trials = fs.readdirSync(path.join(root, "samples", arm)).filter((d) => /^t\d+$/.test(d));
  return trials.flatMap((dir) => {
    const index = readJsonOrEmpty(path.join(root, "samples", arm, dir, "index.json"));
    const labels = readJsonOrEmpty(path.join(root, "labels", arm, `${dir}.json`));
    return Object.entries(index).map(([prompt, { file, toolCalls }]) => {
      const where = `${arm}/${dir}/${prompt}`;
      if (!labels[prompt]) throw new Error(`${where} has no labels`);
      const html = fs.readFileSync(path.join(root, "samples", arm, dir, file), "utf8");
      if (labels[prompt].sha256 !== sampleHash(html)) {
        throw new Error(`${where} changed since it was labeled; label it again`);
      }
      return { prompt, trial: Number(dir.slice(1)), labels: labels[prompt].labels, toolCalls };
    });
  });
}

/**
 * Checks that both conditions hold exactly one run for every prompt and trial. A failed
 * generation is skipped by the scripts, and a missing run would otherwise shrink one condition's
 * denominator without any sign.
 * @param {Run[]} control
 * @param {Run[]} treatment
 * @param {string[]} promptIds every prompt expected in each condition
 * @param {number} trials trials expected per prompt
 * @throws naming the condition and the missing, duplicated, or unexpected runs
 */
export function assertComplete(control, treatment, promptIds, trials) {
  const expected = promptIds.flatMap((p) =>
    Array.from({ length: trials }, (_, i) => `${p}/t${i + 1}`),
  );
  for (const [arm, runs] of [
    ["control", control],
    ["treatment", treatment],
  ]) {
    const counts = new Map();
    for (const r of runs)
      counts.set(`${r.prompt}/t${r.trial}`, (counts.get(`${r.prompt}/t${r.trial}`) ?? 0) + 1);
    const problems = [
      ["missing", expected.filter((k) => !counts.has(k))],
      ["duplicated", [...counts].filter(([, n]) => n > 1).map(([k]) => k)],
      ["unexpected", [...counts.keys()].filter((k) => !expected.includes(k))],
    ].filter(([, keys]) => keys.length);
    if (problems.length || runs.length !== expected.length) {
      const detail = problems.map(([what, keys]) => `${what}: ${keys.join(", ")}`).join("; ");
      throw new Error(`${arm}: ${runs.length} samples, expected ${expected.length}; ${detail}`);
    }
  }
}

/**
 * Totals for one condition.
 * @param {Run[]} runs
 * @param {string} tool name the adoption count looks for (matched as a suffix, since MCP
 *   prefixes tool names with the server)
 */
export function summarize(runs, tool = TOOL) {
  const defects = runs.flatMap((r) => r.labels);
  const categories = {};
  for (const { category } of defects) categories[category] = (categories[category] ?? 0) + 1;
  return {
    samples: runs.length,
    defects: defects.length,
    perSample: defects.length / runs.length,
    withDefect: runs.filter((r) => r.labels.length).length,
    categories,
    calledTool: runs.filter((r) => Object.keys(r.toolCalls).some((n) => n.endsWith(tool))).length,
  };
}

/** Small seeded PRNG (mulberry32), so a bootstrap interval is repeatable. */
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Treatment minus control defects per sample, with a percentile bootstrap interval that resamples
 * whole prompts. Trials of one prompt are not independent (defects cluster on a few prompts), so
 * resampling samples would give an interval that is too narrow.
 * @param {Run[]} control
 * @param {Run[]} treatment
 * @param {{ iterations?: number, seed?: number }} [options]
 * @returns {{ diff: number, low: number, high: number }} `low` and `high` are the 2.5th and
 *   97.5th percentiles
 */
export function bootstrapDiff(control, treatment, { iterations = 5000, seed = 1 } = {}) {
  const prompts = [...new Set([...control, ...treatment].map((r) => r.prompt))];
  const totals = (runs) => {
    const byPrompt = new Map(prompts.map((p) => [p, { defects: 0, samples: 0 }]));
    for (const r of runs) {
      const t = byPrompt.get(r.prompt);
      t.defects += r.labels.length;
      t.samples += 1;
    }
    return byPrompt;
  };
  const [c, t] = [totals(control), totals(treatment)];
  const mean = (byPrompt, picked) => {
    const sum = (key) => picked.reduce((acc, p) => acc + byPrompt.get(p)[key], 0);
    return sum("defects") / sum("samples");
  };
  const next = random(seed);
  const diffs = Array.from({ length: iterations }, () => {
    const picked = prompts.map(() => prompts[Math.floor(next() * prompts.length)]);
    return mean(t, picked) - mean(c, picked);
  }).sort((a, b) => a - b);
  return {
    diff: mean(t, prompts) - mean(c, prompts),
    low: diffs[Math.floor(0.025 * iterations)],
    high: diffs[Math.ceil(0.975 * iterations) - 1],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [control, treatment] = ["control", "treatment"].map((arm) => loadRuns(arm));
  const prompts = JSON.parse(fs.readFileSync(path.join(here, "prompts.json"), "utf8"));
  assertComplete(
    control,
    treatment,
    prompts.map((p) => p.id),
    TRIALS,
  );
  const rounded = (n) => Math.round(n * 1000) / 1000;
  for (const [arm, runs] of [
    ["control", control],
    ["treatment", treatment],
  ]) {
    console.log(arm, JSON.stringify(summarize(runs)));
  }
  const { diff, low, high } = bootstrapDiff(control, treatment);
  console.log(
    `treatment - control: ${rounded(diff)} defects per sample (95% CI ${rounded(low)} to ${rounded(high)})`,
  );
}
