// Generates one eval sample per prompt with headless Claude Code, using only the
// uswds-mcp server (no validator exists yet). Not runtime code: run by hand, once
// per baseline. See README.md#generating-samples.
//
// Usage: node eval/markup/generate.mjs <transcript-dir> [id ...]
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  isolatedClaudeArgs,
  readJsonOrEmpty,
  runPool,
  writeMcpConfig,
  writeSortedJson,
} from "./headless.mjs";

const MODEL = "claude-sonnet-5-5";
const here = path.dirname(new URL(import.meta.url).pathname);
const samplesDir = path.join(here, "samples");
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
  return new Promise((resolve, reject) => {
    const child = spawn("claude", args, { cwd, stdio: ["ignore", "pipe", "inherit"] });
    let buf = "";
    child.stdout.on("data", (d) => (buf += d));
    child.on("close", (code) => {
      fs.writeFileSync(path.join(transcriptDir, `${p.id}.jsonl`), buf);
      if (code !== 0) return reject(new Error(`${p.id}: claude exited ${code}`));
      const written = path.join(cwd, file);
      if (!fs.existsSync(written)) return reject(new Error(`${p.id}: ${file} was not written`));
      fs.copyFileSync(written, path.join(samplesDir, file));
      const events = buf
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      const result = events.find((e) => e.type === "result");
      resolve({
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
      });
    });
  });
}

const index = readJsonOrEmpty(indexFile);
const { results } = await runPool(todo, 4, generate, (p) => p.id);
for (const [p, entry] of results) index[p.id] = entry;
writeSortedJson(indexFile, index);
