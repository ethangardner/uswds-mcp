import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type * as GitSourceModule from "./git-source.js";

// Every git call fails the way execFile reports its own timeout kill. Mocked rather than driven by
// a slow regex, because how long a pattern backtracks depends on the platform's regex engine.
const execFile = vi.hoisted(() =>
  vi.fn((...args: unknown[]) => {
    const callback = args.at(-1) as (err: Error) => void;
    callback(Object.assign(new Error("killed"), { killed: true, signal: "SIGKILL" }));
  }),
);
vi.mock("node:child_process", () => ({ execFile }));

let gitSource: typeof GitSourceModule;

beforeAll(async () => {
  // A pinned ref, so resolving it doesn't call git.
  process.env.USWDS_SOURCE_REF = "v1.0.0";
  gitSource = await import("./git-source.js");
});

afterAll(() => {
  delete process.env.USWDS_SOURCE_REF;
});

describe("git-source when git times out", () => {
  it.each([
    ["searchSource", () => gitSource.searchSource("x"), /timed out.*simplify the pattern/i],
    ["readSourceFile", () => gitSource.readSourceFile("a.txt"), /timed out/],
    ["listSourceEntries", () => gitSource.listSourceEntries("packages"), /timed out/],
  ])("%s reports the timeout, not a missing file", async (_name, call, message) => {
    const err = await call().catch((e: unknown) => e);

    expect(err).not.toBeInstanceOf(gitSource.SourceFileNotFoundError);
    expect((err as Error).message).toMatch(message);
  });

  it.each([
    ["the default", () => gitSource.readSourceFile("a.txt"), 10_000],
    ["a caller's", () => gitSource.searchSource("x", undefined, true, 200), 200],
  ])("kills git with SIGKILL after %s timeout", async (_name, call, timeout) => {
    await call().catch(() => {});

    expect(execFile).toHaveBeenLastCalledWith(
      "git",
      expect.any(Array),
      expect.objectContaining({ timeout, killSignal: "SIGKILL" }),
      expect.any(Function),
    );
  });
});
