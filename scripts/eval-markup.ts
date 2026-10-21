import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validate } from "../src/validator/index.js";

const EVAL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../eval/markup");

/** Labeling-guide category for each rule (eval/markup/README.md#categories). */
const RULE_CATEGORY: Record<string, string> = {
  "uswds/class-known": "class",
  "uswds/bem-structure": "bem",
  "uswds/component-structure": "structure",
  "uswds/aria-contract": "aria",
  "uswds/role-contract": "role",
  "uswds/landmark-semantics": "landmark",
  "uswds/idref": "idref",
  "uswds/js-generated-markup": "js-generated",
  "uswds/deprecated": "deprecated",
  "no-redundant-role": "role",
  "no-abstract-role": "role",
  "aria-label-misuse": "aria",
  "aria-hidden-body": "aria",
  "unique-landmark": "landmark",
};

/** A rule's category; html-validate's other built-ins check general HTML. */
export const categoryOf = (ruleId: string) => RULE_CATEGORY[ruleId] ?? "html";

interface Label {
  line: number;
  category: string;
  description: string;
}
interface Msg {
  ruleId: string;
  line: number;
  severity: string;
  message: string;
}
type Counts = { tp: number; fp: number; fn: number };

/** Longest start tag, in lines, that `tagEnd` will scan before giving up. */
const MAX_TAG_LINES = 20;

/**
 * The last line of the start tag that begins on `line` (labels sit where the tag begins).
 * The scan is bounded: a label on a line inside a Lit expression may have no ">" for a long
 * stretch, and an unbounded scan would let it claim messages far from the label.
 */
function tagEnd(text: string | undefined, line: number): number {
  if (!text) return line;
  const lines = text.split("\n");
  const last = Math.min(lines.length, line - 1 + MAX_TAG_LINES);
  for (let i = line - 1; i < last; i++) if (lines[i].includes(">")) return i + 1;
  return line;
}

/**
 * Match validator messages to labels: same category, and a line from one before the label's
 * start tag to one after its end (a rule may point at the offending attribute of a multi-line
 * tag), each label and message used once. Info messages (skipped custom elements, assumed
 * formats) aren't predictions; `severities` says which levels are.
 */
export function score(
  samples: Record<string, { labels: Label[]; messages: Msg[]; text?: string }>,
  severities: string[] = ["error", "warning"],
  { strict = false } = {},
) {
  const overall: Counts = { tp: 0, fp: 0, fn: 0 };
  const byCategory: Record<string, Counts> = {};
  const bump = (category: string, key: keyof Counts) => {
    overall[key]++;
    (byCategory[category] ??= { tp: 0, fp: 0, fn: 0 })[key]++;
  };
  const falsePositives: Array<Msg & { sample: string }> = [];
  const falseNegatives: Array<Label & { sample: string }> = [];
  const nearMisses: Array<{ sample: string; line: number; labelCategory: string; ruleId: string }> =
    [];

  for (const [sample, { labels, messages, text }] of Object.entries(samples)) {
    const predictions = messages.filter((m) => severities.includes(m.severity));
    // Strict: within ±1 line of the label. Otherwise also anywhere in the label's start tag.
    const end = (l: Label) => (strict ? l.line : tagEnd(text, l.line));
    const near = (m: Msg, l: Label) => m.line >= l.line - 1 && m.line <= end(l) + 1;
    const used = new Set<Msg>();
    for (const l of labels) {
      const hit = predictions.find(
        (m) => !used.has(m) && categoryOf(m.ruleId) === l.category && near(m, l),
      );
      if (hit) {
        used.add(hit);
        bump(l.category, "tp");
      } else {
        bump(l.category, "fn");
        falseNegatives.push({ sample, ...l });
        const other = predictions.find((m) => near(m, l));
        if (other)
          nearMisses.push({
            sample,
            line: l.line,
            labelCategory: l.category,
            ruleId: other.ruleId,
          });
      }
    }
    for (const m of predictions.filter((m) => !used.has(m))) {
      bump(categoryOf(m.ruleId), "fp");
      falsePositives.push({ sample, ...m });
    }
  }
  return { overall, byCategory, falsePositives, falseNegatives, nearMisses };
}

type Sample = { labels: Label[]; messages: Msg[]; text: string };

/**
 * Pair each sample id with its labels. A defect-free sample needs an explicit empty list, so a
 * missing entry (a sample nobody labeled) and an orphan entry (labels for a sample that doesn't
 * exist) both throw instead of silently scoring as defect-free or being ignored.
 */
export function pairLabels(
  ids: string[],
  labels: Record<string, Label[]>,
): Record<string, Label[]> {
  const unlabeled = ids.filter((id) => !(id in labels));
  if (unlabeled.length) throw new Error(`no label entry for sample(s): ${unlabeled.join(", ")}`);
  const orphans = Object.keys(labels).filter((id) => !ids.includes(id));
  if (orphans.length) throw new Error(`no sample for label entr(ies): ${orphans.join(", ")}`);
  return Object.fromEntries(ids.map((id) => [id, labels[id]]));
}

/**
 * Validate every sample in `eval/markup/<samplesDir>` once and pair it with its labels, so the
 * results can be scored under any severity and matching mode without validating again.
 */
export async function loadSamples(
  samplesDir = "samples",
  labelsFile = "labels.json",
): Promise<Record<string, Sample>> {
  const dir = path.join(EVAL_DIR, samplesDir);
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(html|ts)$/.test(f))
    .sort();
  const ids = files.map((f) => f.replace(/\.(html|ts)$/, ""));
  const labels = pairLabels(
    ids,
    JSON.parse(fs.readFileSync(path.join(EVAL_DIR, labelsFile), "utf8")),
  );
  const samples: Record<string, Sample> = {};
  for (const [i, file] of files.entries()) {
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    const report = await validate(text, { format: "auto", filename: file });
    samples[ids[i]] = { labels: labels[ids[i]], messages: report.messages, text };
  }
  return samples;
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "n/a");

/** Precision and recall for each matching mode and severity set, as a markdown table. */
export function metricsTable(samples: Record<string, Sample>): string {
  const rows = ["| Matching | Predictions | Precision | Recall |", "| --- | --- | --: | --: |"];
  for (const strict of [true, false]) {
    for (const [name, severities] of [
      ["errors", ["error"]],
      ["errors + warnings", ["error", "warning"]],
    ] as const) {
      const { tp, fp, fn } = score(samples, [...severities], { strict }).overall;
      const mode = strict ? "strict (±1 line)" : "start tag (±1 line around it)";
      rows.push(
        `| ${mode} | ${name} | ${pct(tp, tp + fp)} (${tp}/${tp + fp}) | ${pct(tp, tp + fn)} (${tp}/${tp + fn}) |`,
      );
    }
  }
  return rows.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [samplesDir, labelsFile] = process.argv.slice(2);
  const samples = await loadSamples(samplesDir, labelsFile);
  console.log(metricsTable(samples));
  const r = score(samples);
  for (const [c, k] of Object.entries(r.byCategory).sort()) {
    console.log(`  ${c}: tp ${k.tp} fp ${k.fp} fn ${k.fn}`);
  }
  for (const f of r.falsePositives)
    console.log(`FP ${f.sample}:${f.line} ${f.ruleId} ${f.message}`);
  for (const f of r.falseNegatives)
    console.log(`FN ${f.sample}:${f.line} [${f.category}] ${f.description}`);
  for (const n of r.nearMisses)
    console.log(`near ${n.sample}:${n.line} label ${n.labelCategory}, rule ${n.ruleId}`);
}
