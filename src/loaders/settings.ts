import path from "node:path";
import { loadYaml, tryLoadYaml } from "../lib/yaml-loader.js";
import { GLOBAL_SETTINGS_DIR, UTILITY_MODULES_FILE } from "../config.js";
import type { SettingGroup, UtilityModule } from "../types.js";

const SETTING_FILES: Array<[slug: string, file: string]> = [
  ["general", "01-general.yml"],
  ["color", "color.yml"],
  ["spacing", "spacing.yml"],
  ["typography", "typography.yml"],
  ["utilities", "utilities.yml"],
];

export async function loadSettings(): Promise<Map<string, SettingGroup>> {
  const settings = new Map<string, SettingGroup>();

  await Promise.all(
    SETTING_FILES.map(async ([slug, file]) => {
      const data = await loadYaml<Omit<SettingGroup, "slug">>(path.join(GLOBAL_SETTINGS_DIR, file));
      settings.set(slug, { slug, ...data });
    }),
  );

  return settings;
}

export async function loadUtilityModules(): Promise<UtilityModule[]> {
  return (await tryLoadYaml<UtilityModule[]>(UTILITY_MODULES_FILE)) ?? [];
}
