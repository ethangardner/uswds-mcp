import path from "node:path";
import { loadYaml, tryLoadYaml } from "../lib/yaml-loader.js";
import { TOKENS_DIR } from "../config.js";
import type { TokenStore } from "../types.js";

export async function loadTokens(): Promise<TokenStore> {
  const typesettingDir = path.join(TOKENS_DIR, "typesetting");

  const [
    color,
    spacing,
    shadow,
    opacity,
    zIndex,
    flex,
    size,
    family,
    weight,
    lineHeight,
    letterSpacing,
    measure,
  ] = await Promise.all([
    loadYaml<Record<string, unknown>>(path.join(TOKENS_DIR, "color.yml")),
    loadYaml<Record<string, unknown>>(path.join(TOKENS_DIR, "spacing.yml")),
    tryLoadYaml<unknown[]>(path.join(TOKENS_DIR, "shadow.yml")),
    tryLoadYaml<unknown[]>(path.join(TOKENS_DIR, "opacity.yml")),
    tryLoadYaml<unknown[]>(path.join(TOKENS_DIR, "z-index.yml")),
    tryLoadYaml<unknown[]>(path.join(TOKENS_DIR, "flex.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "size.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "family.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "weight.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "line-height.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "letterspacing.yml")),
    tryLoadYaml<unknown>(path.join(typesettingDir, "measure.yml")),
  ]);

  return {
    color,
    spacing,
    shadow: shadow ?? [],
    opacity: opacity ?? [],
    zIndex: zIndex ?? [],
    flex: flex ?? [],
    typography: {
      size,
      family,
      weight,
      lineHeight,
      letterSpacing,
      measure,
    },
  };
}
