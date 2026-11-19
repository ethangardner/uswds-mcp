import path from "node:path";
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

// Optional DTCG token package (e.g. uswds-elements-fork/packages/tokens).
// Points at the package root; token JSON is read from its `tokens/` folder.
// No default: when unset, the DTCG tools report that they aren't configured.
// An empty value counts as unset, so it can't silently resolve to <cwd>/tokens.
export const USWDS_DTCG_TOKENS_ROOT = process.env.USWDS_DTCG_TOKENS_ROOT || undefined;
