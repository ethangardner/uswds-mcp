// Compares defects per sample between the two conditions in samples/ and labels/.
// Usage: node eval/markup/compare.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { countBy, readJsonOrEmpty, readPrompts } from "./headless.mjs";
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
 * @param {Record<string, Run[]>} arms runs by condition name
 * @param {string[]} promptIds every prompt expected in each condition
 * @param {number} trials trials expected per prompt
 * @throws naming the condition and the missing, duplicated, or unexpected runs
 */
export function assertComplete(arms, promptIds, trials) {
  const expected = promptIds.flatMap((p) =>
    Array.from({ length: trials }, (_, i) => `${p}/t${i + 1}`),
  );
  for (const [arm, runs] of Object.entries(arms)) {
    const counts = countBy(runs, (r) => `${r.prompt}/t${r.trial}`);
    const problems = [
      ["missing", expected.filter((k) => !counts[k])],
      ["duplicated", Object.keys(counts).filter((k) => counts[k] > 1)],
      ["unexpected", Object.keys(counts).filter((k) => !expected.includes(k))],
    ].filter(([, keys]) => keys.length);
    if (problems.length) {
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
  const categories = countBy(defects, (d) => d.category);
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

/** Defects in a run: the default quantity {@link bootstrapDiff} averages. */
const defectCount = (r) => r.labels.length;

/**
 * Sums `perRun` and counts samples for each prompt.
 * @param {Run[]} runs
 * @param {(r: Run) => number} [perRun]
 * @returns {Map<string, { defects: number, samples: number }>} keyed by prompt id
 */
function totalsByPrompt(runs, perRun = defectCount) {
  const byPrompt = new Map();
  for (const r of runs) {
    const t = byPrompt.get(r.prompt) ?? { defects: 0, samples: 0 };
    byPrompt.set(r.prompt, { defects: t.defects + perRun(r), samples: t.samples + 1 });
  }
  return byPrompt;
}

/**
 * Treatment minus control mean per sample, with a percentile bootstrap interval that resamples
 * whole prompts. Trials of one prompt are not independent (defects cluster on a few prompts), so
 * resampling samples would give an interval that is too narrow.
 *
 * The interval covers prompt sampling only. Labels are taken as fixed, so labeler variance and
 * the one-label-per-occurrence counting rule are not in it.
 * @param {Run[]} control
 * @param {Run[]} treatment
 * @param {{ iterations?: number, seed?: number, perRun?: (r: Run) => number }} [options]
 *   `perRun` is the quantity averaged; defects by default, or for example `1` for a sample with
 *   any defect and `0` otherwise
 * @returns {{ diff: number, low: number, high: number }} `low` and `high` are the 2.5th and
 *   97.5th percentiles
 */
export function bootstrapDiff(
  control,
  treatment,
  { iterations = 5000, seed = 1, perRun = defectCount } = {},
) {
  const prompts = [...new Set([...control, ...treatment].map((r) => r.prompt))];
  const [c, t] = [totalsByPrompt(control, perRun), totalsByPrompt(treatment, perRun)];
  const mean = (byPrompt, picked) => {
    const sum = (key) => picked.reduce((acc, p) => acc + (byPrompt.get(p)?.[key] ?? 0), 0);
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

/**
 * A sign test over prompts: how many had fewer mean defects with the tool, how many more, and how
 * many the same, with the two-sided exact binomial p for improved vs. worsened (ties dropped).
 * It uses only the direction per prompt, so unlike {@link bootstrapDiff} it doesn't depend on how
 * many labels one mistake earns.
 * @param {Run[]} control
 * @param {Run[]} treatment
 * @returns {{ improved: number, worsened: number, tied: number, p: number }}
 */
export function signTest(control, treatment) {
  const mean = ({ defects, samples } = { defects: 0, samples: 1 }) => defects / samples;
  const [c, t] = [totalsByPrompt(control), totalsByPrompt(treatment)];
  const signs = [...c.keys()].map((p) => Math.sign(mean(t.get(p)) - mean(c.get(p))));
  const improved = signs.filter((s) => s < 0).length;
  const worsened = signs.filter((s) => s > 0).length;
  const n = improved + worsened;
  let tail = 0;
  for (let k = 0, choose = 1; k <= Math.min(improved, worsened); k++) {
    tail += choose / 2 ** n;
    choose = (choose * (n - k)) / (k + 1);
  }
  return { improved, worsened, tied: signs.length - n, p: Math.min(1, 2 * tail) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arms = { control: loadRuns("control"), treatment: loadRuns("treatment") };
  assertComplete(
    arms,
    readPrompts().map((p) => p.id),
    TRIALS,
  );
  const rounded = (n) => Math.round(n * 1000) / 1000;
  for (const [arm, runs] of Object.entries(arms)) console.log(arm, JSON.stringify(summarize(runs)));
  const interval = (label, options) => {
    const { diff, low, high } = bootstrapDiff(arms.control, arms.treatment, options);
    console.log(
      `treatment - control, ${label}: ${rounded(diff)} (95% CI ${rounded(low)} to ${rounded(high)})`,
    );
  };
  interval("defects per sample");
  interval("share of samples with a defect", { perRun: (r) => Number(r.labels.length > 0) });
  const { improved, worsened, tied, p } = signTest(arms.control, arms.treatment);
  console.log(
    `prompts: ${improved} improved, ${worsened} worsened, ${tied} tied; sign test p = ${p.toPrecision(2)}`,
  );
}
