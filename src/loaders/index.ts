import { loadComponents } from "./components.js";
import { loadTemplates } from "./templates.js";
import { loadPatterns } from "./patterns.js";
import { loadUtilities } from "./utilities.js";
import { loadTokens } from "./tokens.js";
import { buildSearchIndex } from "../lib/search-index.js";
import { USWDS_VERSION } from "../config.js";
import type { ContentStore, TokenStore } from "../types.js";

/** The token store a failed token load falls back to. */
export const EMPTY_TOKENS: TokenStore = {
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

export async function loadAllContent(): Promise<ContentStore> {
  const [components, templates, patterns, utilities, tokens] = await Promise.all([
    settle("components", loadComponents(), new Map()),
    settle("templates", loadTemplates(), new Map()),
    settle("patterns", loadPatterns(), new Map()),
    settle("utilities", loadUtilities(), new Map()),
    settle("tokens", loadTokens(), EMPTY_TOKENS),
  ]);

  const searchIndex = buildSearchIndex({ components, templates, patterns, utilities });
  return {
    components,
    templates,
    patterns,
    utilities,
    tokens,
    uswdsVersion: USWDS_VERSION,
    searchIndex,
  };
}
