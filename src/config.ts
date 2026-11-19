import path from "node:path";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// This project is a standalone sibling of uswds-site (both under ~/devspace/).
// dist/server.js is at uswds-mcp/dist/server.js
// src/config.ts is at uswds-mcp/src/config.ts
// Either way, ../../uswds-site reaches the sibling repo from uswds-mcp/
export const SITE_ROOT = process.env.USWDS_SITE_ROOT ?? path.resolve(__dirname, "../../uswds-site");
export const SITE_DIR = SITE_ROOT; // Alias for clarity in some contexts

export const COMPONENTS_DIR = path.join(SITE_ROOT, "_components");
export const TEMPLATES_DIR = path.join(SITE_ROOT, "_templates");
export const PATTERNS_DIR = path.join(SITE_ROOT, "pages/patterns");
export const UTILITIES_DIR = path.join(SITE_ROOT, "_utilities");
export const TOKENS_DIR = path.join(SITE_ROOT, "_data/tokens");
export const SETTINGS_DIR = path.join(SITE_ROOT, "_data/settings/components");
export const GLOBAL_SETTINGS_DIR = path.join(SITE_ROOT, "_data/settings");
export const UTILITY_MODULES_FILE = path.join(SITE_ROOT, "_data/utility-modules.yml");
export const PACKAGES_FILE = path.join(SITE_ROOT, "_data/packages.yml");
export const LIFECYCLE_FILE = path.join(SITE_ROOT, "_data/lifecycle-status.yml");

// uswds-mcp is also a sibling of the uswds (source) repo under ~/devspace/.
// Source is read via `git show`/`git ls-tree`/`git grep` against a git ref,
// so the checkout's currently-checked-out branch doesn't matter.
export const USWDS_SOURCE_ROOT =
  process.env.USWDS_SOURCE_ROOT ?? path.resolve(__dirname, "../../uswds");

// Optional pin/override (tag, branch, or commit). If unset, git-source.ts
// resolves the most recent stable vX.Y.Z release tag at startup, so the
// server always tracks the latest USWDS release without code changes.
export const USWDS_SOURCE_REF_OVERRIDE = process.env.USWDS_SOURCE_REF;

/**
 * Fail fast when `root` isn't a uswds-site checkout. Without this, a misconfigured server starts with
 * no content and answers "not found" to everything, with nothing saying why.
 *
 * @throws Error naming USWDS_SITE_ROOT and the path it tried.
 */
export async function assertSiteRoot(root = SITE_ROOT): Promise<void> {
  const componentsDir = path.join(root, "_components");
  const found = await stat(componentsDir).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (found) return;
  throw new Error(
    `USWDS_SITE_ROOT must point at a uswds-site checkout, but ${componentsDir} isn't a readable directory. ` +
      `Clone https://github.com/uswds/uswds-site and set USWDS_SITE_ROOT to its path.`,
  );
}
