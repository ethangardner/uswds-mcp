import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Pin } from "../config.js";

const execFileAsync = promisify(execFile);

/** Older than any real fetch, so a staging directory this old was left by a killed one. */
const STALE_STAGING_MS = 60 * 60 * 1000;

/**
 * Remove `dest`'s staging directories left behind by a fetch that was killed, e.g. by an MCP
 * client closing during a first start. Recent ones are left alone, since another process may
 * still be fetching into them.
 *
 * @param dest - The cache directory whose `<dest>.tmp-*` siblings to clean up.
 */
async function removeStaleStaging(dest: string): Promise<void> {
  const prefix = `${path.basename(dest)}.tmp-`;
  const names = await readdir(path.dirname(dest)).catch(() => []);
  for (const name of names.filter((n) => n.startsWith(prefix))) {
    const dir = path.join(path.dirname(dest), name);
    // Gone since readdir: another process renamed or removed it, so there's nothing to clean.
    const st = await stat(dir).catch(() => undefined);
    if (st && Date.now() - st.mtimeMs > STALE_STAGING_MS) {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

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
  await removeStaleStaging(dest);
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
    // Another process renamed its copy into place first. Renames are atomic, so `dest` is
    // complete whatever this process's own error was (ENOTEMPTY on Linux, EPERM on Windows).
    if (existsSync(dest)) return;
    const detail = (err as { stderr?: string }).stderr?.trim() || String(err);
    throw new Error(`${pin.name}: couldn't fetch ${pin.url} at ${pin.commit}. ${detail}`, {
      cause: err,
    });
  }
}
