import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runClaude, runPool, writeMcpConfig } from "./headless.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "headless-test-"));

/** Runs `runClaude` against a `node -e` child that prints `stdout` and exits with `code`. */
function runFake({ stdout = "", code = 0, parse = (s) => s, command = process.execPath }) {
  const dir = tmp();
  const transcriptPath = path.join(dir, "t.txt");
  const script = `process.stdout.write(${JSON.stringify(stdout)}); process.exit(${code})`;
  return {
    transcriptPath,
    promise: runClaude(["-e", script], { cwd: dir, transcriptPath, parse, command }),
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

describe("writeMcpConfig", () => {
  it("writes an absolute server path, because claude starts the server from another directory", () => {
    const file = writeMcpConfig(tmp(), path.join("..", "uswds-mcp-control", "dist"));
    const [serverJs] = JSON.parse(fs.readFileSync(file, "utf8")).mcpServers["uswds-mcp"].args;

    expect(path.isAbsolute(serverJs)).toBe(true);
    expect(serverJs).toBe(path.resolve("..", "uswds-mcp-control", "dist", "server.js"));
  });
});
