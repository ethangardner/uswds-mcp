import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Pin } from "../config.js";

const execFileAsync = promisify(execFile);

/**
 * Make sure `dest` holds `pin.paths` of `pin.url` at `pin.commit`, fetching them if it doesn't.
 * The fetch is shallow, partial and sparse, so only the pinned paths' files at that one commit
 * are downloaded. It lands in a staging directory beside `dest` and is renamed into place, so
 * `dest` is either missing or complete, and a cached tree is never fetched again.
 *
 * @param pin - The repo, commit and paths to fetch.
 * @param dest - The cache directory for this pin.
 * @throws If git fails, naming the pin, its URL and commit, and git's own message. Nothing is
 *   left behind, so the next call fetches again.
 */
export async function ensurePinnedTree(pin: Pin, dest: string): Promise<void> {
  if (existsSync(dest)) return;
  let staging = "";
  // No prompts: a bad URL must fail startup, not wait for credentials on a stdio server.
  const git = (...args: string[]) =>
    execFileAsync("git", ["-C", staging, ...args], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
  try {
    await mkdir(path.dirname(dest), { recursive: true });
    staging = await mkdtemp(`${dest}.tmp-`);
    await git("init", "-q");
    await git("sparse-checkout", "set", "--no-cone", ...pin.paths.map((p) => `/${p}/`));
    await git("fetch", "-q", "--depth", "1", "--filter=blob:none", pin.url, pin.commit);
    await git("checkout", "-q", "FETCH_HEAD");
    await rm(path.join(staging, ".git"), { recursive: true, force: true });
    await rename(staging, dest);
  } catch (err) {
    if (staging) await rm(staging, { recursive: true, force: true });
    // Another process renamed its copy of the same commit into place first.
    const code = (err as NodeJS.ErrnoException).code;
    if ((code === "ENOTEMPTY" || code === "EEXIST") && existsSync(dest)) return;
    const detail = (err as { stderr?: string }).stderr?.trim() || String(err);
    throw new Error(`${pin.name}: couldn't fetch ${pin.url} at ${pin.commit}. ${detail}`, {
      cause: err,
    });
  }
}
