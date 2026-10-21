import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const repo = mkdtempSync(path.join(tmpdir(), "git-source-"));

vi.mock("../config.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../config.js")>()),
  USWDS_SOURCE_ROOT: repo,
}));

const git = (...args: string[]) =>
  execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...args]);

beforeAll(() => {
  git("init", "-q");
  mkdirSync(path.join(repo, "packages/usa-card"), { recursive: true });
  writeFileSync(
    path.join(repo, "packages/usa-card/old.twig"),
    "<div>unchanged body</div>\n".repeat(20),
  );
  git("add", ".");
  git("commit", "-qm", "base");
  git("tag", "v1");
  renameSync(
    path.join(repo, "packages/usa-card/old.twig"),
    path.join(repo, "packages/usa-card/new.twig"),
  );
  git("add", "-A");
  git("commit", "-qm", "rename");
  git("tag", "v2");
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("changedFiles", () => {
  it("lists both paths of a renamed file, so a spec citing the old path is still flagged", async () => {
    const { changedFiles } = await import("./git-source.js");

    expect(await changedFiles("v1", "v2", "packages")).toEqual([
      "packages/usa-card/new.twig",
      "packages/usa-card/old.twig",
    ]);
  });
});
