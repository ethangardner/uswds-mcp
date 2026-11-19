import fs from "node:fs/promises";
import { loadComponents } from "./components.js";
import { loadTemplates } from "./templates.js";
import { loadPatterns } from "./patterns.js";
import { loadUtilities } from "./utilities.js";
import { loadSettings, loadUtilityModules } from "./settings.js";
import { loadTokens } from "./tokens.js";
import { loadDtcgTokens } from "./dtcg-tokens.js";
import { buildSearchIndex } from "../lib/search-index.js";
import { SITE_ROOT, USWDS_DTCG_TOKENS_ROOT } from "../config.js";
import type { ContentStore, TokenStore } from "../types.js";

const EMPTY_TOKENS: TokenStore = {
  color: {},
  spacing: {},
  shadow: [],
  opacity: [],
  zIndex: [],
  flex: [],
  conversion: [],
  order: [],
  special: {},
  typography: {},
};

/**
 * Runs one content category's loader in isolation: a malformed file in one
 * category (e.g. components) must degrade only that category, not crash the
 * whole server — every other category should still load and serve normally.
 */
async function settle<T>(name: string, promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    process.stderr.write(
      `Warning: failed to load ${name}; continuing with empty data. ${String(err)}\n`,
    );
    return fallback;
  }
}

async function readUswdsVersion(): Promise<string> {
  try {
    const pkgPath = `${SITE_ROOT}/package.json`;
    const raw = await fs.readFile(pkgPath, "utf-8");
    const pkg = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return pkg.dependencies?.["@uswds/uswds"] ?? pkg.devDependencies?.["@uswds/uswds"] ?? "unknown";
  } catch {
    return "unknown";
  }
}

export async function loadAllContent(): Promise<ContentStore> {
  const [
    components,
    templates,
    patterns,
    utilities,
    settings,
    utilityModules,
    tokens,
    dtcgTokens,
    uswdsVersion,
  ] = await Promise.all([
    settle("components", loadComponents(), new Map()),
    settle("templates", loadTemplates(), new Map()),
    settle("patterns", loadPatterns(), new Map()),
    settle("utilities", loadUtilities(), new Map()),
    settle("settings", loadSettings(), new Map()),
    settle("utility modules", loadUtilityModules(), []),
    settle("tokens", loadTokens(), EMPTY_TOKENS),
    settle("DTCG tokens", loadDtcgTokens(USWDS_DTCG_TOKENS_ROOT), null),
    readUswdsVersion(),
  ]);

  const searchIndex = buildSearchIndex({ components, templates, patterns, utilities, settings });
  return {
    components,
    templates,
    patterns,
    utilities,
    settings,
    utilityModules,
    tokens,
    dtcgTokens,
    uswdsVersion,
    searchIndex,
  };
}
