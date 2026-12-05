// Shared plumbing for the eval scripts that drive headless Claude Code.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** A run that hasn't exited after this long is treated as hung. */
const DEFAULT_TIMEOUT_MS = 20 * 60 * 1000;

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
 * Arguments that give a run read-only file tools (`Read`, `Glob`, `Grep`) scoped to a USWDS
 * checkout, so a labeler can read the Twig templates without reaching the eval's own files.
 * @param {string} uswdsDir path to a checkout of the uswds repo
 * @param {string} tag the release tag the checkout must be exactly at
 * @returns {string[]}
 * @throws if the checkout isn't at `tag`, so labels can't silently come from another version
 */
export function uswdsReferenceArgs(uswdsDir, tag) {
  const dir = path.resolve(uswdsDir);
  let at = "none";
  try {
    at = execFileSync("git", ["-C", dir, "describe", "--tags", "--exact-match"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Not a repo, or HEAD has no tag: reported below.
  }
  if (at !== tag) throw new Error(`${dir} is at ${at}, not ${tag}`);
  // A leading `//` makes a permission rule an absolute path; a bare tool name would allow reads
  // anywhere, including the samples' index.json.
  const scope = ["Read", "Glob", "Grep"].map((tool) => `${tool}(/${dir}/**)`).join(",");
  return ["--add-dir", dir, "--allowedTools", scope];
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
 * @param {number} [options.timeoutMs] kill the run after this long (default 20 minutes)
 * @returns {Promise<R>}
 * @throws rejects on spawn errors (such as `claude` missing), nonzero exit, a timeout, or a throw
 *   from `parse`
 */
export function runClaude(
  args,
  { cwd, transcriptPath, parse, command = "claude", timeoutMs = DEFAULT_TIMEOUT_MS },
) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "inherit"] });
    let buf = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d) => (buf += d));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        fs.writeFileSync(transcriptPath, buf);
        if (timedOut) throw new Error(`claude timed out after ${timeoutMs} ms`);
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
 * @param {(item: T, result: R) => void} [onResult] called as each item succeeds
 * @returns {Promise<{ results: Map<T, R>, failures: string[] }>}
 */
export async function runPool(items, concurrency, task, name, onResult = () => {}) {
  const queue = [...items];
  const results = new Map();
  const failures = [];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        const result = await task(item);
        results.set(item, result);
        onResult(item, result);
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
 * Runs `task` over `items` and merges each result into the JSON object in `file` under its key,
 * writing the file as each item succeeds. An interrupted run then leaves the file matching
 * whatever the finished items already wrote elsewhere (such as copied samples), instead of stale.
 * @template T, R
 * @param {string} file JSON object file; created if missing, existing keys kept
 * @param {T[]} items
 * @param {(item: T) => Promise<R>} task
 * @param {{ key?: (item: T) => string, concurrency?: number }} [options] `key` names an item in
 *   the file and in log lines (default: the item itself)
 * @returns {Promise<string[]>} the keys of items that failed
 */
export async function runAndMerge(file, items, task, { key = String, concurrency = 4 } = {}) {
  const merged = readJsonOrEmpty(file);
  const { failures } = await runPool(items, concurrency, task, key, (item, result) => {
    merged[key(item)] = result;
    writeSortedJson(file, merged);
  });
  return failures;
}

/**
 * The items whose id is in `only`, or all of them when `only` is empty.
 * @template T
 * @param {T[]} items
 * @param {string[]} only ids from the command line
 * @param {(item: T) => string} id
 * @returns {T[]}
 * @throws on an id no item has, so a typo fails instead of exiting 0 having done nothing
 */
export function selectById(items, only, id) {
  const unknown = only.filter((o) => !items.some((i) => id(i) === o));
  if (unknown.length) throw new Error(`unknown id: ${unknown.join(", ")}`);
  return only.length ? items.filter((i) => only.includes(id(i))) : items;
}

/**
 * A fresh, empty temp directory for one run.
 * @param {string} prefix
 * @returns {string}
 */
export const freshDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

/**
 * Splits a stream-json transcript into events and finds its result event.
 * @param {string} stdout one JSON object per line
 * @returns {{ events: object[], result: object }}
 * @throws on a malformed line or when there is no result event, i.e. a truncated run
 */
export function parseStreamJson(stdout) {
  const events = stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const result = events.find((e) => e.type === "result");
  if (!result) throw new Error("transcript has no result event");
  return { events, result };
}

/**
 * Counts items by a key.
 * @template T
 * @param {T[]} items
 * @param {(item: T) => string} key
 * @returns {Record<string, number>}
 */
export function countBy(items, key) {
  const counts = {};
  for (const item of items) counts[key(item)] = (counts[key(item)] ?? 0) + 1;
  return counts;
}

/**
 * Counts tool calls by name across a stream-json transcript.
 * @param {object[]} events parsed stream-json lines
 * @returns {Record<string, number>}
 */
export function countToolCalls(events) {
  const uses = events
    .filter((e) => e.type === "assistant")
    .flatMap((e) => e.message.content.filter((c) => c.type === "tool_use"));
  return countBy(uses, (c) => c.name);
}

/**
 * Which build of the server a run used: the commit of the checkout `distDir` sits in, whether that
 * checkout had uncommitted changes, and when `server.js` was built. The build time matters as
 * much as the commit, since a `dist` older than the checkout's last commit doesn't contain it.
 * @param {string} distDir the server's `dist` directory
 * @returns {{ commit: string, dirty: boolean, builtAt: string }}
 * @throws if `distDir` isn't inside a git checkout or has no `server.js`
 */
export function serverBuild(distDir) {
  const git = (...args) =>
    execFileSync("git", ["-C", path.resolve(distDir), ...args], { encoding: "utf8" }).trim();
  return {
    commit: git("rev-parse", "HEAD"),
    dirty: git("status", "--porcelain") !== "",
    builtAt: fs.statSync(path.join(distDir, "server.js")).mtime.toISOString(),
  };
}

/**
 * Writes an object as pretty JSON with keys sorted, so reruns diff cleanly.
 * @param {string} file
 * @param {Record<string, unknown>} obj
 */
export function writeSortedJson(file, obj) {
  // Code-unit order: localeCompare would order case and punctuation by the host's ICU data.
  const sorted = Object.fromEntries(
    Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
}

/**
 * The eval's prompts, from `prompts.json` beside this file.
 * @returns {{ id: string, prompt: string }[]}
 */
export function readPrompts() {
  return JSON.parse(fs.readFileSync(new URL("./prompts.json", import.meta.url), "utf8"));
}

/**
 * Reads a JSON object file, or returns `{}` when it doesn't exist yet.
 * @param {string} file
 * @returns {Record<string, any>}
 */
export function readJsonOrEmpty(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
}
