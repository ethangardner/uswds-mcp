import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

/** The USWDS release the server serves. Changing it means changing both pins below too. */
export const USWDS_VERSION = "3.14.0";

/** A repo at one commit, of which only `paths` are fetched. */
export interface Pin {
  /** Names the cache directory, e.g. `uswds-site`. */
  name: string;
  url: string;
  /** A full commit SHA. */
  commit: string;
  /** Repo-relative directories to fetch. */
  paths: string[];
}

/** The USWDS source at the v3.14.0 tag's commit; the golden renders come from its packages/. */
export const SOURCE_PIN: Pin = {
  name: "uswds",
  url: "https://github.com/ethangardner/uswds.git",
  commit: "92391c3b1bf536d15fe85846c16c2c0937049b16",
  paths: ["packages"],
};

/** uswds-site at its 3.14.0 release merge; the guidance comes from it. */
export const SITE_PIN: Pin = {
  name: "uswds-site",
  url: "https://github.com/ethangardner/uswds-site.git",
  commit: "ff93f88c4b48de4564177b5689c92e7498046d85",
  paths: [
    "_components",
    "_templates",
    "_utilities",
    "_data",
    "_includes",
    "pages/patterns",
    "pages/design-tokens/color",
  ],
};

/**
 * Where a pin's files are cached: one directory per commit and set of paths, so a cached tree
 * never changes, and adding a path to a pin fetches it instead of reusing a tree without it.
 *
 * @param cacheHome - Defaults to `XDG_CACHE_HOME`, else `~/.cache`.
 * @returns `<cacheHome>/uswds-mcp/<name>-<commit>-<8 hex digits of the paths' hash>`.
 */
export const pinnedTreeDir = (
  pin: Pin,
  cacheHome = process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"),
) => {
  const pathsHash = createHash("sha256").update(pin.paths.join("\0")).digest("hex").slice(0, 8);
  return path.join(cacheHome, "uswds-mcp", `${pin.name}-${pin.commit}-${pathsHash}`);
};

export const SITE_ROOT = pinnedTreeDir(SITE_PIN);
export const SITE_DIR = SITE_ROOT; // Alias for clarity in some contexts

export const COMPONENTS_DIR = path.join(SITE_ROOT, "_components");
export const TEMPLATES_DIR = path.join(SITE_ROOT, "_templates");
export const PATTERNS_DIR = path.join(SITE_ROOT, "pages/patterns");
export const COLOR_GUIDANCE_DIR = path.join(SITE_ROOT, "pages/design-tokens/color");
export const INCLUDES_DIR = path.join(SITE_ROOT, "_includes");
export const UTILITIES_DIR = path.join(SITE_ROOT, "_utilities");
export const TOKENS_DIR = path.join(SITE_ROOT, "_data/tokens");
export const SETTINGS_DIR = path.join(SITE_ROOT, "_data/settings/components");
export const PACKAGES_FILE = path.join(SITE_ROOT, "_data/packages.yml");
export const LIFECYCLE_FILE = path.join(SITE_ROOT, "_data/lifecycle-status.yml");

export const USWDS_SOURCE_ROOT = pinnedTreeDir(SOURCE_PIN);

/** The uswds repo's tag for a release, e.g. `v3.14.0` for `3.14.0`. */
export const releaseTag = (version: string) => `v${version}`;
