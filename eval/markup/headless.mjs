// Shared plumbing for the eval scripts that drive headless Claude Code.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Writes an MCP config that enables only one built uswds-mcp server.
 * @param {string} dir directory to write `mcp.json` into (created if missing)
 * @param {string} distDir the server's `dist` directory, containing `server.js`
 * @returns {string} path to the config file
 */
export function writeMcpConfig(dir, distDir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "mcp.json");
  // Absolute, because claude starts the server from the run's own directory, not this one.
  const server = { command: "node", args: [path.resolve(distDir, "server.js")] };
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { "uswds-mcp": server } }));
  return file;
}

/**
 * Arguments that isolate a `claude -p` run: only the uswds-mcp server, and none
 * of the user's CLAUDE.md, settings, skills, or saved sessions.
 * @param {string} prompt
 * @param {string} model
 * @param {string} mcpConfig path from {@link writeMcpConfig}
 * @returns {string[]}
 */
export function isolatedClaudeArgs(prompt, model, mcpConfig) {
  return [
    "-p",
    prompt,
    "--model",
    model,
    "--strict-mcp-config",
    "--mcp-config",
    mcpConfig,
    "--setting-sources",
    "project",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--allowedTools",
    "mcp__uswds-mcp__*",
  ];
}

/**
 * Runs one headless `claude` process, saves its raw stdout as a transcript, and
 * parses it. Everything after the child exits runs inside the Promise, so a
 * truncated or malformed transcript rejects (and {@link runPool} skips the item)
 * instead of surfacing as an uncaught exception that loses the whole run.
 * @template R
 * @param {string[]} args arguments for the command
 * @param {object} options
 * @param {string} options.cwd working directory for the run
 * @param {string} options.transcriptPath where raw stdout is written, even on failure
 * @param {(stdout: string) => R} options.parse turns stdout into the result; may throw
 * @param {string} [options.command] executable to run; overridable for tests
 * @returns {Promise<R>}
 * @throws rejects on spawn errors (such as `claude` missing), nonzero exit, or a throw from `parse`
 */
export function runClaude(args, { cwd, transcriptPath, parse, command = "claude" }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "inherit"] });
    let buf = "";
    child.stdout.on("data", (d) => (buf += d));
    child.on("error", reject);
    child.on("close", (code) => {
      try {
        fs.writeFileSync(transcriptPath, buf);
        if (code !== 0) throw new Error(`claude exited ${code}`);
        resolve(parse(buf));
      } catch (err) {
        reject(err);
      }
    });
  });
}

/**
 * Runs `task` over `items` with at most `concurrency` in flight. A failed item is
 * logged and skipped so one bad run doesn't lose the others.
 * @template T, R
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T) => Promise<R>} task
 * @param {(item: T) => string} name label for log lines
 * @returns {Promise<{ results: Map<T, R>, failures: string[] }>}
 */
export async function runPool(items, concurrency, task, name) {
  const queue = [...items];
  const results = new Map();
  const failures = [];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        results.set(item, await task(item));
        console.log(`ok ${name(item)}`);
      } catch (err) {
        failures.push(name(item));
        console.error(`${name(item)}: ${err instanceof Error ? err.message : err}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (failures.length) {
    console.error(`failed: ${failures.join(" ")}`);
    process.exitCode = 1;
  }
  return { results, failures };
}

/**
 * Writes an object as pretty JSON with keys sorted, so reruns diff cleanly.
 * @param {string} file
 * @param {Record<string, unknown>} obj
 */
export function writeSortedJson(file, obj) {
  const sorted = Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
}

/**
 * Reads a JSON object file, or returns `{}` when it doesn't exist yet.
 * @param {string} file
 * @returns {Record<string, any>}
 */
export function readJsonOrEmpty(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
}
