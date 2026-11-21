import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Make an empty site directory where the loaders read the pinned site: its cache directory under
 * a fresh `XDG_CACHE_HOME`. Call it before importing the loaders, since config reads the
 * variable once, at import.
 *
 * @returns The site directory, and a cleanup that removes it and restores `XDG_CACHE_HOME`.
 */
export async function pinnedSiteFixture() {
  const saved = process.env.XDG_CACHE_HOME;
  const cacheHome = await mkdtemp(path.join(tmpdir(), "uswds-mcp-cache-"));
  process.env.XDG_CACHE_HOME = cacheHome;
  // Imported here, after the variable is set, so config's paths use the fixture's cache.
  const { SITE_ROOT } = await import("../../config.js");
  await mkdir(SITE_ROOT, { recursive: true });

  const cleanup = async () => {
    if (saved === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved;
    await rm(cacheHome, { recursive: true, force: true });
  };
  return { siteRoot: SITE_ROOT, cleanup };
}
