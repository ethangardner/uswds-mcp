import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  countBy,
  countToolCalls,
  parseStreamJson,
  runAndMerge,
  runClaude,
  runPool,
  selectById,
  serverBuild,
  uswdsReferenceArgs,
  writeMcpConfig,
  writeSortedJson,
} from "./headless.mjs";

const dirs = [];
const tmp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "headless-test-"));
  dirs.push(dir);
  return dir;
};
afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** Runs `runClaude` against a `node -e` child that runs `script` (by default, prints and exits). */
function runFake({
  stdout = "",
  code = 0,
  parse = (s) => s,
  command = process.execPath,
  script,
  timeoutMs,
}) {
  const dir = tmp();
  const transcriptPath = path.join(dir, "t.txt");
  const body = script ?? `process.stdout.write(${JSON.stringify(stdout)}); process.exit(${code})`;
  return {
    transcriptPath,
    promise: runClaude(["-e", body], { cwd: dir, transcriptPath, parse, command, timeoutMs }),
  };
}

describe("runClaude", () => {
  it("resolves with the parsed stdout and writes the transcript", async () => {
    const { promise, transcriptPath } = runFake({ stdout: '{"a":1}', parse: JSON.parse });
    await expect(promise).resolves.toEqual({ a: 1 });
    expect(fs.readFileSync(transcriptPath, "utf8")).toBe('{"a":1}');
  });

  it("rejects, rather than throwing uncaught, when parse throws on a truncated transcript", async () => {
    const { promise, transcriptPath } = runFake({ stdout: '{"a":', parse: JSON.parse });
    await expect(promise).rejects.toThrow();
    expect(fs.readFileSync(transcriptPath, "utf8")).toBe('{"a":');
  });

  it("rejects on a nonzero exit without parsing", async () => {
    const parse = () => {
      throw new Error("should not run");
    };
    const { promise } = runFake({ stdout: "x", code: 3, parse });
    await expect(promise).rejects.toThrow(/exited 3/);
  });

  it("rejects when the command cannot be spawned", async () => {
    const { promise } = runFake({ command: "definitely-not-a-command-xyz" });
    await expect(promise).rejects.toThrow(/ENOENT/);
  });

  it("kills a run that outlives its timeout and rejects, so one hung run can't stall the pool", async () => {
    const { promise } = runFake({ script: "setTimeout(() => {}, 60000)", timeoutMs: 200 });
    await expect(promise).rejects.toThrow(/timed out after 200 ms/);
  });

  it("lets runPool log and skip a bad item", async () => {
    const good = runFake({ stdout: "1", parse: Number });
    const bad = runFake({ stdout: "{", parse: JSON.parse });
    const { results, failures } = await runPool(
      [good, bad],
      2,
      (f) => f.promise,
      (f) => f.transcriptPath,
    );
    expect(results.size).toBe(1);
    expect(failures).toEqual([bad.transcriptPath]);
    process.exitCode = 0;
  });
});

describe("runAndMerge", () => {
  const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

  it("saves each result as it finishes, keeping earlier entries and skipping failures", async () => {
    const file = path.join(tmp(), "out.json");
    writeSortedJson(file, { a: "kept" });
    const seen = [];

    await runAndMerge(
      file,
      ["b", "fail", "c"],
      (id) => {
        // With one worker, every earlier result is already on disk when the next item starts.
        seen.push(Object.keys(read(file)));
        if (id === "fail") return Promise.reject(new Error("boom"));
        return Promise.resolve(`got ${id}`);
      },
      { concurrency: 1 },
    );

    expect(read(file)).toEqual({ a: "kept", b: "got b", c: "got c" });
    expect(seen).toEqual([["a"], ["a", "b"], ["a", "b"]]);
    process.exitCode = 0;
  });
});

describe("selectById", () => {
  const items = [{ id: "h01" }, { id: "h02" }];

  it.each([
    [[], ["h01", "h02"]],
    [["h02"], ["h02"]],
  ])("selects %j", (only, expected) => {
    expect(selectById(items, only, (i) => i.id).map((i) => i.id)).toEqual(expected);
  });

  it("throws on an id that isn't there, instead of quietly doing nothing", () => {
    expect(() => selectById(items, ["h01", "h1"], (i) => i.id)).toThrow(/unknown id.*h1/);
  });
});

describe("parseStreamJson", () => {
  it("returns the events and the result event", () => {
    const stdout = '{"type":"assistant"}\n\n{"type":"result","num_turns":2}\n';

    expect(parseStreamJson(stdout)).toEqual({
      events: [{ type: "assistant" }, { type: "result", num_turns: 2 }],
      result: { type: "result", num_turns: 2 },
    });
  });

  it("throws when the transcript has no result event", () => {
    expect(() => parseStreamJson('{"type":"assistant"}\n')).toThrow(/no result event/);
  });
});

describe("countToolCalls", () => {
  it("counts tool_use blocks by name across assistant messages", () => {
    const use = (name) => ({ type: "tool_use", name });
    const events = [
      { type: "assistant", message: { content: [use("a"), { type: "text" }, use("b")] } },
      { type: "user", message: { content: [use("ignored")] } },
      { type: "assistant", message: { content: [use("a")] } },
    ];

    expect(countToolCalls(events)).toEqual({ a: 2, b: 1 });
  });
});

describe("countBy", () => {
  it("counts items by key", () => {
    expect(countBy(["x", "y", "x"], (s) => s)).toEqual({ x: 2, y: 1 });
  });
});

describe("writeSortedJson", () => {
  it("sorts keys by code unit, independent of locale", () => {
    const file = path.join(tmp(), "s.json");
    writeSortedJson(file, { b: 1, B: 2, a: 3 });

    expect(Object.keys(JSON.parse(fs.readFileSync(file, "utf8")))).toEqual(["B", "a", "b"]);
  });
});

describe("serverBuild", () => {
  const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" });

  it("records the checkout's commit, whether it was dirty, and when dist was built", () => {
    const repo = tmp();
    git(repo, "init", "-q");
    fs.writeFileSync(path.join(repo, "a.txt"), "a");
    git(repo, "add", "-A");
    git(repo, "-c", "user.email=t@example.com", "-c", "user.name=T", "commit", "-qm", "a");
    fs.mkdirSync(path.join(repo, "dist"));
    fs.writeFileSync(path.join(repo, "dist", "server.js"), "");

    const build = serverBuild(path.join(repo, "dist"));

    expect(build).toEqual({
      commit: git(repo, "rev-parse", "HEAD").trim(),
      dirty: true, // dist/ itself is untracked here
      builtAt: fs.statSync(path.join(repo, "dist", "server.js")).mtime.toISOString(),
    });
  });
});

describe("writeMcpConfig", () => {
  it("writes an absolute server path, because claude starts the server from another directory", () => {
    const file = writeMcpConfig(tmp(), path.join("..", "uswds-mcp-control", "dist"));
    const [serverJs] = JSON.parse(fs.readFileSync(file, "utf8")).mcpServers["uswds-mcp"].args;

    expect(path.isAbsolute(serverJs)).toBe(true);
    expect(serverJs).toBe(path.resolve("..", "uswds-mcp-control", "dist", "server.js"));
  });
});

describe("uswdsReferenceArgs", () => {
  /** Makes a git repo with one commit, tagged `tag` when given. */
  function repoAt(tag) {
    const dir = tmp();
    const git = (...args) => execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
    git("init", "-q");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x");
    if (tag) git("tag", tag);
    return dir;
  }

  it("grants read-only file tools scoped to the checkout", () => {
    const dir = repoAt("v3.14.0");
    expect(uswdsReferenceArgs(dir, "v3.14.0")).toEqual([
      "--add-dir",
      dir,
      "--allowedTools",
      `Read(/${dir}/**),Glob(/${dir}/**),Grep(/${dir}/**)`,
    ]);
  });

  it.each([
    ["a different tag", "v3.13.0"],
    ["no tag", undefined],
  ])("rejects a checkout with %s", (_label, tag) => {
    expect(() => uswdsReferenceArgs(repoAt(tag), "v3.14.0")).toThrow(/v3\.14\.0/);
  });
});
