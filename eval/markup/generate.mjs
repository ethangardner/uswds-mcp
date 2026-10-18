// Generates one eval sample per prompt with headless Claude Code, using only the
// uswds-mcp server. Not runtime code: run by hand, once per measured set. See
// README.md#generating-samples.
//
// EVAL_SET=validated puts the validator in the loop: the run's project settings install
// capped-hook.mjs as a PostToolUse hook on Write|Edit, and samples go to samples-validated/.
// The uswds-mcp server it uses (dist/server.js) has the validate_markup tool.
//
// Usage: [EVAL_SET=validated] node eval/markup/generate.mjs <transcript-dir> [id ...]
import { execFileSync } from "node:child_process";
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

const MODEL = "claude-sonnet-5-5";
const here = path.dirname(new URL(import.meta.url).pathname);
const validated = process.env.EVAL_SET === "validated";
const samplesDir = path.join(here, validated ? "samples-validated" : "samples");
const indexFile = path.join(samplesDir, "index.json");

const [transcriptDir, ...only] = process.argv.slice(2);
if (!transcriptDir) throw new Error("usage: generate.mjs <transcript-dir> [id ...]");

const SUFFIX = {
  html: (file) => `\n\nSave the markup to \`${file}\` in the current directory.`,
  lit: (file) =>
    `\n\nRender into light DOM so the global USWDS CSS applies. Save the component as \`${file}\` in the current directory.`,
};

const prompts = JSON.parse(fs.readFileSync(path.join(here, "prompts.json"), "utf8"));
const todo = only.length ? prompts.filter((p) => only.includes(p.id)) : prompts;
const mcpServerCommit = execFileSync("git", ["-C", here, "rev-parse", "HEAD"]).toString().trim();
const mcpConfig = writeMcpConfig(transcriptDir);
fs.mkdirSync(samplesDir, { recursive: true });

/**
 * Counts tool calls by name across a stream-json transcript.
 * @param {object[]} events parsed stream-json lines
 * @returns {Record<string, number>}
 */
function countToolCalls(events) {
  const counts = {};
  for (const e of events.filter((e) => e.type === "assistant")) {
    for (const c of e.message.content.filter((c) => c.type === "tool_use")) {
      counts[c.name] = (counts[c.name] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Runs one prompt in a fresh empty directory and copies the file it writes into samples/.
 * @param {{ id: string, format: "html" | "lit", prompt: string }} p
 * @returns {Promise<object>} the provenance entry for samples/index.json
 * @throws if the agent exits non-zero or doesn't write the requested file
 */
function generate(p) {
  const file = `${p.id}.${p.format === "lit" ? "ts" : "html"}`;
  const fullPrompt = p.prompt + SUFFIX[p.format](file);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), `markup-eval-${p.id}-`));
  if (validated) {
    const hook = { type: "command", command: `node ${path.join(here, "capped-hook.mjs")}` };
    fs.mkdirSync(path.join(cwd, ".claude"));
    fs.writeFileSync(
      path.join(cwd, ".claude", "settings.json"),
      JSON.stringify({ hooks: { PostToolUse: [{ matcher: "Write|Edit", hooks: [hook] }] } }),
    );
  }
  const args = [
    ...isolatedClaudeArgs(fullPrompt, MODEL, mcpConfig),
    "--permission-mode",
    "acceptEdits",
    // The sample should reflect what the model + MCP server know, not the open web.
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
      const events = stdout
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      const result = events.find((e) => e.type === "result");
      if (!result) throw new Error("transcript has no result event");
      // Copy last, so a bad transcript never overwrites a labeled sample.
      fs.copyFileSync(written, path.join(samplesDir, file));
      const hookFile = path.join(cwd, ".uswds-hook-runs.json");
      const hookRuns = fs.existsSync(hookFile)
        ? JSON.parse(fs.readFileSync(hookFile, "utf8"))[file]
        : undefined;
      return {
        file,
        format: p.format,
        model: Object.keys(result.modelUsage ?? {}).join(",") || MODEL,
        date: startedAt,
        mcpServerCommit,
        prompt: fullPrompt,
        toolCalls: countToolCalls(events),
        numTurns: result.num_turns,
        durationMs: result.duration_ms,
        costUsd: result.total_cost_usd,
        ...(validated
          ? { validatorInLoop: true, hookRuns: hookRuns ?? { runs: 0, failures: 0 } }
          : {}),
      };
    },
  });
}

const index = readJsonOrEmpty(indexFile);
const { results } = await runPool(todo, 4, generate, (p) => p.id);
for (const [p, entry] of results) index[p.id] = entry;
writeSortedJson(indexFile, index);
