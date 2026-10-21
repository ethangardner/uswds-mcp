// Blind second labeling pass: a fresh headless Claude Code run per sample, given
// only README.md's labeling guide, the sample, and the uswds-mcp tools. It never
// sees pass A. See README.md#two-independent-labeling-passes.
//
// The labeler never gets the validator (validate_markup is disallowed), so labels stay
// independent of what is being measured. EVAL_SET=validated labels samples-validated/ into
// labels-validated/pass-b.json.
//
// Usage: [EVAL_SET=validated] node eval/markup/label-pass-b.mjs <transcript-dir> [id ...]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  isolatedClaudeArgs,
  readJsonOrEmpty,
  runClaude,
  runPool,
  writeMcpConfig,
  writeSortedJson,
} from "./headless.mjs";

const MODEL = "claude-opus-5-5";
const here = path.dirname(new URL(import.meta.url).pathname);
const validated = process.env.EVAL_SET === "validated";
const samplesName = validated ? "samples-validated" : "samples";
const outFile = path.join(here, validated ? "labels-validated" : "labels", "pass-b.json");

const [transcriptDir, ...only] = process.argv.slice(2);
if (!transcriptDir) throw new Error("usage: label-pass-b.mjs <transcript-dir> [id ...]");

const readme = fs.readFileSync(path.join(here, "README.md"), "utf8");
const guide = readme.slice(readme.indexOf("## Labeling guide"), readme.indexOf("## Process"));
const index = JSON.parse(fs.readFileSync(path.join(here, samplesName, "index.json"), "utf8"));
const ids = Object.keys(index).filter((id) => !only.length || only.includes(id));
const mcpConfig = writeMcpConfig(transcriptDir);

/**
 * Builds the labeling prompt for one sample. Lines are numbered so the labeler
 * reports the same 1-based lines pass A uses.
 * @param {string} id sample id
 * @returns {string}
 */
function promptFor(id) {
  const { file, prompt } = index[id];
  const source = fs.readFileSync(path.join(here, samplesName, file), "utf8");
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
    "Use the uswds-mcp tools to check the USWDS v3.14.0 Twig templates and guidance before",
    "deciding. Don't guess from memory when a template can settle it.",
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
 * Labels one sample in a fresh empty directory, with no write tools.
 * @param {string} id
 * @returns {Promise<object[]>} the labels the run returned
 * @throws if the run fails or its reply isn't a JSON array
 */
function label(id) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), `markup-label-${id}-`));
  const args = [
    ...isolatedClaudeArgs(promptFor(id), MODEL, mcpConfig),
    "--disallowedTools",
    "Bash,WebFetch,WebSearch,Agent,Write,Edit,mcp__uswds-mcp__validate_markup",
    "--output-format",
    "json",
  ];
  return runClaude(args, {
    cwd,
    transcriptPath: path.join(transcriptDir, `${id}.label.json`),
    parse: (stdout) => {
      const reply = JSON.parse(stdout).result.trim();
      const labels = JSON.parse(reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1));
      if (!Array.isArray(labels)) throw new Error("reply is not an array");
      return labels;
    },
  });
}

const passB = readJsonOrEmpty(outFile);
const { results } = await runPool(ids, 4, label, (id) => id);
for (const [id, labels] of results) passB[id] = labels;
writeSortedJson(outFile, passB);
