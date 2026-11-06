// Generates one sample per prompt with headless Claude Code, using only a built uswds-mcp server.
// Not runtime code: run by hand, once per condition and trial. See README.md#method.
//
// Usage: ARM=<control|treatment> TRIAL=<n> CONTROL_DIST=<dir> TREATMENT_DIST=<dir>  # either may be relative \
//   node eval/markup/generate.mjs <transcript-dir> [id ...] < /dev/null
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  countToolCalls,
  freshDir,
  isolatedClaudeArgs,
  parseStreamJson,
  readPrompts,
  runAndMerge,
  runClaude,
  selectById,
  serverBuild,
  writeMcpConfig,
} from "./headless.mjs";

const MODEL = "claude-sonnet-5-5";
const here = path.dirname(fileURLToPath(import.meta.url));
const { ARM: arm, TRIAL: trial } = process.env;
const dist = { control: process.env.CONTROL_DIST, treatment: process.env.TREATMENT_DIST }[arm];
if (!dist || !trial) throw new Error("set ARM (control|treatment), TRIAL, and that arm's *_DIST");

const [transcriptDir, ...only] = process.argv.slice(2);
if (!transcriptDir) throw new Error("usage: generate.mjs <transcript-dir> [id ...]");

const samplesDir = path.join(here, "samples", arm, `t${trial}`);
const indexFile = path.join(samplesDir, "index.json");
const todo = selectById(readPrompts(), only, (p) => p.id);
const mcpConfig = writeMcpConfig(transcriptDir, dist);
// Read once: every sample of this run used the same build.
const server = serverBuild(dist);
fs.mkdirSync(samplesDir, { recursive: true });

/**
 * Runs one prompt in a fresh empty directory and copies the file it writes into the samples
 * directory.
 * @param {{ id: string, prompt: string }} p
 * @returns {Promise<object>} the provenance entry for index.json
 * @throws if the agent exits non-zero or doesn't write the requested file
 */
function generate(p) {
  const file = `${p.id}.html`;
  const fullPrompt = `${p.prompt}\n\nSave the markup to \`${file}\` in the current directory.`;
  const cwd = freshDir(`markup-eval-${p.id}-`);
  const args = [
    ...isolatedClaudeArgs(fullPrompt, MODEL, mcpConfig),
    "--permission-mode",
    "acceptEdits",
    // The sample should reflect what the model and the MCP server know, not the open web.
    "--disallowedTools",
    "Bash,WebFetch,WebSearch,Agent",
    "--output-format",
    "stream-json",
    "--verbose",
  ];
  const startedAt = new Date().toISOString();
  return runClaude(args, {
    cwd,
    transcriptPath: path.join(transcriptDir, `${p.id}.jsonl`),
    parse: (stdout) => {
      const written = path.join(cwd, file);
      if (!fs.existsSync(written)) throw new Error(`${file} was not written`);
      const { events, result } = parseStreamJson(stdout);
      // Copy last, so a bad transcript never overwrites a labeled sample.
      fs.copyFileSync(written, path.join(samplesDir, file));
      return {
        file,
        arm,
        server,
        model: Object.keys(result.modelUsage ?? {}).join(",") || MODEL,
        date: startedAt,
        prompt: fullPrompt,
        toolCalls: countToolCalls(events),
        numTurns: result.num_turns,
        durationMs: result.duration_ms,
        costUsd: result.total_cost_usd,
      };
    },
  });
}

await runAndMerge(indexFile, todo, generate, { key: (p) => p.id });
