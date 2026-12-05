// Labeling: a fresh headless Claude Code run per sample, given only README.md's labeling guide,
// the sample, the uswds-mcp tools, and read-only file tools scoped to a USWDS v3.14.0 checkout
// (USWDS_DIR). It isn't told the condition, and it can't read the samples' index.json, which
// records it: the run starts in an empty directory and no other path is added. The sample itself
// can still hint at it (see README.md#limits). Every sample is labeled with the treatment server,
// so both conditions get the same labeler.
//
// Usage: ARM=<control|treatment> TRIAL=<n> TREATMENT_DIST=<dir> [USWDS_DIR=<dir>] \
//   node eval/markup/label.mjs <transcript-dir> [id ...] < /dev/null
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractGuide, parseLabels, sampleHash } from "./labels.mjs";
import {
  freshDir,
  isolatedClaudeArgs,
  runAndMerge,
  runClaude,
  selectById,
  uswdsReferenceArgs,
  writeMcpConfig,
} from "./headless.mjs";

const MODEL = "claude-opus-5-5";
const USWDS_TAG = "v3.14.0";
const here = path.dirname(fileURLToPath(import.meta.url));
const { ARM: arm, TRIAL: trial, TREATMENT_DIST: dist } = process.env;
if (!arm || !trial || !dist) throw new Error("set ARM, TRIAL, and TREATMENT_DIST");

const [transcriptDir, ...only] = process.argv.slice(2);
if (!transcriptDir) throw new Error("usage: label.mjs <transcript-dir> [id ...]");

const samplesDir = path.join(here, "samples", arm, `t${trial}`);
const outFile = path.join(here, "labels", arm, `t${trial}.json`);
const readme = fs.readFileSync(path.join(here, "README.md"), "utf8");
const guide = extractGuide(readme);
const index = JSON.parse(fs.readFileSync(path.join(samplesDir, "index.json"), "utf8"));
const ids = selectById(Object.keys(index), only, (id) => id);
const mcpConfig = writeMcpConfig(transcriptDir, dist);
const referenceArgs = uswdsReferenceArgs(
  process.env.USWDS_DIR ?? path.join(here, "../../../uswds"),
  USWDS_TAG,
);

/**
 * Builds the labeling prompt for one sample. Lines are numbered so labels use 1-based lines.
 * @param {string} id sample id
 * @param {string} source the sample's text
 * @returns {string}
 */
function promptFor(id, source) {
  const { file, prompt } = index[id];
  const numbered = source
    .split("\n")
    .map((l, i) => `${String(i + 1).padStart(4)}| ${l}`)
    .join("\n");
  return [
    "You are labeling defects in USWDS markup written by an AI agent, for an evaluation set.",
    "Follow this labeling guide exactly:",
    "",
    guide,
    "",
    "Read the component's Twig template and content JSON in packages/usa-<name>/src/ of the",
    "USWDS v3.14.0 checkout (use Glob to find it), and use the uswds-mcp tools for guidance,",
    "before deciding. Don't guess from memory when a template can settle it.",
    "",
    `The agent was asked:\n> ${prompt.split("\n")[0]}`,
    "",
    `Sample \`${file}\` (line numbers added; they are not part of the file):`,
    "```",
    numbered,
    "```",
    "",
    "Reply with ONLY a JSON array of labels in the guide's format, or [] if there are no",
    "defects. No prose before or after the JSON.",
  ].join("\n");
}

/**
 * Labels one sample in a fresh empty directory, with read-only file tools scoped to the USWDS
 * checkout and no shell.
 * @param {string} id
 * @returns {Promise<{ sha256: string, labels: object[] }>} the labels the run returned, with the
 *   hash of the sample text they describe
 * @throws if the run fails or its reply isn't a valid label array (see {@link parseLabels})
 */
function label(id) {
  const source = fs.readFileSync(path.join(samplesDir, index[id].file), "utf8");
  const cwd = freshDir(`markup-label-${id}-`);
  const args = [
    ...isolatedClaudeArgs(promptFor(id, source), MODEL, mcpConfig),
    ...referenceArgs,
    "--disallowedTools",
    "Bash,WebFetch,WebSearch,Agent,Write,Edit",
    "--output-format",
    "json",
  ];
  return runClaude(args, {
    cwd,
    transcriptPath: path.join(transcriptDir, `${id}.label.json`),
    parse: (stdout) => ({
      sha256: sampleHash(source),
      labels: parseLabels(JSON.parse(stdout).result, source.split("\n").length),
    }),
  });
}

await runAndMerge(outFile, ids, label);
