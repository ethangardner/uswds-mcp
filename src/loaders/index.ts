import fs from "node:fs/promises";
import { loadComponents } from "./components.js";
import { loadPatterns } from "./patterns.js";
import { loadUtilities } from "./utilities.js";
import { loadSettings, loadUtilityModules } from "./settings.js";
import { loadTokens } from "./tokens.js";
import { buildSearchIndex } from "../lib/search-index.js";
import { SITE_ROOT } from "../config.js";
import type { ContentStore } from "../types.js";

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
  const [components, patterns, utilities, settings, utilityModules, tokens, uswdsVersion] =
    await Promise.all([
      loadComponents(),
      loadPatterns(),
      loadUtilities(),
      loadSettings(),
      loadUtilityModules(),
      loadTokens(),
      readUswdsVersion(),
    ]);

  const searchIndex = buildSearchIndex({ components, patterns, utilities, settings });
  return {
    components,
    patterns,
    utilities,
    settings,
    utilityModules,
    tokens,
    uswdsVersion,
    searchIndex,
  };
}
