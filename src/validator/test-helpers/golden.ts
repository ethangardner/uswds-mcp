import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { GoldenIndex } from "../generate/render-golden.js";
import type { Message } from "../report.js";

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data");

/** Committed refs, oldest first. */
const refs = () =>
  fs
    .readdirSync(DATA_DIR)
    .filter((d) => /^v\d/.test(d))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/** Hand-reviewed golden suite policy (ADR 0001, "Golden suite policy"). */
export interface GoldenPolicy {
  /** Demo pages that aren't components; they're left out of the golden suite. */
  excluded: Array<{ id: string; reason: string }>;
  /** Messages excused on specific lines because they're real upstream defects or data gaps. */
  knownIssues: Array<{ file: string; ruleId: string; lines: number[]; reason: string }>;
}

export interface GoldenCase {
  id: string;
  kind: "page" | "fragment";
  html: string;
}

const readJson = <T>(...parts: string[]): T =>
  JSON.parse(fs.readFileSync(path.join(DATA_DIR, ...parts), "utf8"));

/** The golden suite policy for a ref (default: the newest committed ref). */
export function goldenPolicy(ref = refs().at(-1)!): GoldenPolicy {
  return readJson(ref, "golden-policy.json");
}

/** One row per golden render that the policy doesn't exclude, for `it.each`. */
export function goldenCases(ref = refs().at(-1)!): GoldenCase[] {
  const index = readJson<GoldenIndex>(ref, "golden", "index.json");
  const excluded = new Set(goldenPolicy(ref).excluded.map((e) => e.id));
  return index.entries
    .filter((e) => !excluded.has(e.id))
    .map((e) => ({
      id: e.id,
      kind: e.kind,
      html: fs.readFileSync(path.join(DATA_DIR, ref, "golden", `${e.id}.html`), "utf8"),
    }));
}

/** Split a golden case's errors into those the policy excuses and those it doesn't. */
export function triageErrors(id: string, messages: Message[], ref = refs().at(-1)!) {
  const issues = goldenPolicy(ref).knownIssues.filter((k) => k.file === id);
  const isKnown = (m: Message) =>
    issues.some((k) => k.ruleId === m.ruleId && k.lines.includes(m.line));
  const errors = messages.filter((m) => m.severity === "error");
  return { unexpected: errors.filter((m) => !isKnown(m)), known: errors.filter(isKnown), issues };
}
