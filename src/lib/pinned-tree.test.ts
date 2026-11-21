import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Pin } from "../config.js";
import {
  createGitFixtureRepo,
  fixtureGit,
  removeGitFixtureRepo,
} from "./test-support/git-fixture.js";
import { ensurePinnedTree } from "./pinned-tree.js";

const INDEX = "packages/usa-accordion/src/index.js";

let repo: string;
let pin: Pin;
let cache: string;
let dest: string;

beforeEach(async () => {
  const fixture = await createGitFixtureRepo();
  repo = fixture.root;
  pin = { name: "uswds", url: `file://${repo}`, commit: fixture.commit, paths: ["packages"] };
  cache = await mkdtemp(path.join(tmpdir(), "uswds-mcp-cache-"));
  dest = path.join(cache, "uswds-mcp", "uswds-pinned");
});

afterEach(async () => {
  await removeGitFixtureRepo(repo);
  await rm(cache, { recursive: true, force: true });
});

describe("ensurePinnedTree", () => {
  it("fetches only the pinned paths, without git metadata", async () => {
    await ensurePinnedTree(pin, dest);

    await expect(readdir(dest)).resolves.toEqual(["packages"]);
    await expect(readFile(path.join(dest, INDEX), "utf8")).resolves.toBe(
      "export function init() {}\n",
    );
  });

  it("fetches the pinned commit, not the branch tip", async () => {
    await writeFile(path.join(repo, INDEX), "unreleased\n");
    await fixtureGit(repo, "commit", "-am", "next");

    await ensurePinnedTree(pin, dest);

    await expect(readFile(path.join(dest, INDEX), "utf8")).resolves.toBe(
      "export function init() {}\n",
    );
  });

  it("leaves an existing cached tree alone, without fetching", async () => {
    await mkdir(dest, { recursive: true });

    await expect(ensurePinnedTree({ ...pin, url: "file:///nowhere" }, dest)).resolves.toBe(
      undefined,
    );
    await expect(readdir(dest)).resolves.toEqual([]);
  });

  it("removes staging folders a killed fetch left behind, but not one still in use", async () => {
    const stale = `${dest}.tmp-killed`;
    const live = `${dest}.tmp-running`;
    await Promise.all([mkdir(stale, { recursive: true }), mkdir(live, { recursive: true })]);
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(stale, twoHoursAgo, twoHoursAgo);

    await ensurePinnedTree(pin, dest);

    await expect(readdir(path.dirname(dest))).resolves.toEqual(
      [path.basename(dest), path.basename(live)].sort(),
    );
  });

  it("skips a staging folder that is gone by the time cleanup checks its age", async () => {
    // A dangling symlink is listed by readdir but fails stat with ENOENT, like a folder
    // another process renamed or removed between the two calls.
    await mkdir(path.dirname(dest), { recursive: true });
    await symlink(path.join(cache, "gone"), `${dest}.tmp-gone`);

    await ensurePinnedTree(pin, dest);

    expect(existsSync(path.join(dest, INDEX))).toBe(true);
  });

  it("handles two fetches of the same pin at once", async () => {
    await Promise.all([ensurePinnedTree(pin, dest), ensurePinnedTree(pin, dest)]);

    expect(existsSync(path.join(dest, INDEX))).toBe(true);
    await expect(readdir(path.dirname(dest))).resolves.toEqual(["uswds-pinned"]);
  });

  it("names the repo and commit when the fetch fails, and leaves nothing behind", async () => {
    const missing = { ...pin, commit: "0".repeat(40) };

    await expect(ensurePinnedTree(missing, dest)).rejects.toThrow(
      `uswds: couldn't fetch ${pin.url} at ${"0".repeat(40)}`,
    );
    await expect(readdir(path.dirname(dest))).resolves.toEqual([]);
  });
});
