// Parsing and checking for the labeling step, kept apart from label.mjs so it can be tested
// without running a labeler.
import { createHash } from "node:crypto";

/** The categories README.md's labeling guide defines. */
export const CATEGORIES = [
  "js-generated",
  "deprecated",
  "class",
  "bem",
  "idref",
  "aria",
  "role",
  "landmark",
  "structure",
  "html",
];

/**
 * Fingerprint of a sample's text. Labels are stored with it, so labels made for one version of a
 * sample are never applied to another.
 * @param {string} text
 * @returns {string} hex sha256
 */
export const sampleHash = (text) => createHash("sha256").update(text).digest("hex");

/**
 * Cuts the labeling guide out of the README: from its heading up to the next one.
 * @param {string} readme
 * @returns {string}
 * @throws if either heading is missing, since the labeler would otherwise get a wrong guide
 */
export function extractGuide(readme) {
  const start = readme.indexOf("## Labeling guide");
  const end = readme.indexOf("## Method");
  if (start < 0 || end < start) {
    throw new Error('README.md needs a "## Labeling guide" heading followed by "## Method"');
  }
  return readme.slice(start, end);
}

/**
 * Parses a labeler's reply into labels.
 * @param {string} reply the model's text: a JSON array, optionally in one ```json fence
 * @param {number} lineCount lines in the labeled sample; a label past it points at nothing
 * @returns {{ line: number, category: string }[]} labels, each with at least a 1-based integer
 *   `line` within the sample and a known `category`
 * @throws if the reply is anything else, including prose around the array, because a malformed
 *   label would otherwise be saved and counted as a defect
 */
export function parseLabels(reply, lineCount) {
  const text = reply.trim();
  const fenced = text.match(/^```(?:json)?\n([\s\S]*)\n```$/);
  const labels = JSON.parse(fenced ? fenced[1] : text);
  if (!Array.isArray(labels)) throw new Error("reply is not an array");
  for (const label of labels) {
    const ok =
      label !== null &&
      typeof label === "object" &&
      Number.isInteger(label.line) &&
      label.line >= 1 &&
      label.line <= lineCount &&
      CATEGORIES.includes(label.category);
    if (!ok) throw new Error(`invalid label: ${JSON.stringify(label)}`);
  }
  return labels;
}
