import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "uswds-upstream.sh");
const TAG = "v9.9.9";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], {
    cwd,
    stdio: "pipe",
  });

/** Builds a fake uswds clone with one release tag and a work repo whose origin may hold the review branch. */
function setup(root: string, reviewBranchExists: boolean) {
  const uswds = path.join(root, "uswds");
  fs.mkdirSync(uswds);
  git(uswds, "init", "-q");
  git(uswds, "commit", "-q", "--allow-empty", "-m", "release");
  git(uswds, "tag", TAG);

  const origin = path.join(root, "origin.git");
  git(root, "init", "-q", "--bare", origin);
  const work = path.join(root, "work");
  git(root, "clone", "-q", origin, work);
  git(work, "commit", "-q", "--allow-empty", "-m", "init");
  git(work, "push", "-q", "origin", "HEAD:main");
  if (reviewBranchExists)
    git(work, "push", "-q", "origin", `HEAD:refs/heads/uswds-upstream/${TAG}`);
  return { uswds, work };
}

function runScript(uswds: string, work: string) {
  const outputFile = path.join(work, "github-output");
  const result = spawnSync("bash", [SCRIPT, uswds, "unused-site"], {
    cwd: work,
    env: { ...process.env, GITHUB_OUTPUT: outputFile },
    encoding: "utf8",
  });
  const outputs = fs.existsSync(outputFile) ? fs.readFileSync(outputFile, "utf8") : "";
  return { ...result, outputs };
}

describe("uswds-upstream.sh review branch", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "uswds-upstream-"));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("skips when the review branch for the tag already exists, so reviewer commits survive", () => {
    const { uswds, work } = setup(root, true);

    const result = runScript(uswds, work);

    expect(result.status).toBe(0);
    expect(result.outputs).toContain("skip=true");
    expect(result.stdout).toContain(`::notice::`);
  });

  it("goes on to generate when no review branch exists", () => {
    const { uswds, work } = setup(root, false);

    const result = runScript(uswds, work);

    expect(result.outputs).toContain("skip=false");
  });
});
