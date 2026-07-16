import type { ContentStore } from "../types.js";
import { jsonResult } from "../lib/tool-result.js";

export const listSettingsTool = {
  name: "list_settings",
  description:
    "List USWDS global/theme-level Sass settings groups (general, color, spacing, typography, " +
    "utilities), as documented at designsystem.digital.gov/documentation/settings/. These are " +
    "system-wide theme variables (e.g. $theme-namespace, $theme-utility-breakpoints), distinct " +
    "from the per-component settings returned by get_component.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
  handler(_args: unknown, store: ContentStore) {
    const groups = [...store.settings.values()]
      .map((group) => ({
        slug: group.slug,
        name: group.name,
        description: group.description,
        settingCount: group.contents.length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return jsonResult(groups);
  },
};
