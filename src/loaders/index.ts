import { loadComponents } from "./components.js";
import { loadTemplates } from "./templates.js";
import { loadPatterns } from "./patterns.js";
import { loadUtilities } from "./utilities.js";
import { loadTokens } from "./tokens.js";
import { loadColorGuidance } from "./color-guidance.js";
import { buildSearchIndex } from "../lib/search-index.js";
import { USWDS_VERSION } from "../config.js";
import type { ContentStore } from "../types.js";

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
  const [components, templates, patterns, utilities, tokens, colorGuidance] = await Promise.all([
    settle("components", loadComponents(), new Map()),
    settle("templates", loadTemplates(), new Map()),
    settle("patterns", loadPatterns(), new Map()),
    settle("utilities", loadUtilities(), new Map()),
    settle("tokens", loadTokens(), new Map()),
    settle("color guidance", loadColorGuidance(), new Map()),
  ]);

  const searchIndex = buildSearchIndex({
    components,
    templates,
    patterns,
    utilities,
    colorGuidance,
  });
  return {
    components,
    templates,
    patterns,
    utilities,
    tokens,
    colorGuidance,
    uswdsVersion: USWDS_VERSION,
    searchIndex,
  };
}
