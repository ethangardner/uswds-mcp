import { z } from "zod";
import type { ContentStore, SettingItem } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { getSettingNotes } from "../lib/settings-notes.js";

function withNotes(item: SettingItem): SettingItem {
  const notes = getSettingNotes(item.var);
  return notes ? { ...item, notes } : item;
}

const CATEGORIES = ["general", "color", "spacing", "typography", "utilities"] as const;

const schema = z.object({
  category: z
    .enum(CATEGORIES)
    .describe("Settings category: general, color, spacing, typography, or utilities."),
});

export const getSettingsTool = {
  name: "get_settings",
  description:
    "Get a full USWDS global/theme-level settings group by category (general, color, spacing, " +
    "typography, utilities), as documented at designsystem.digital.gov/documentation/settings/. " +
    "Each entry includes the Sass variable name, default value, and description. The 'utilities' " +
    "category also includes the full utility-modules table (all 57 Sass utility modules with " +
    "their base class prefix), matching the page's Utility modules table. Use list_settings to " +
    "see all categories, or get_component for per-component settings. To set these from a " +
    "DTCG token package, use get_token_overrides.",
  inputSchema: {
    type: "object" as const,
    properties: {
      category: {
        type: "string",
        enum: [...CATEGORIES],
        description: "Settings category.",
      },
    },
    required: ["category"],
  },
  handler(args: unknown, store: ContentStore) {
    const { category } = schema.parse(args);
    const group = store.settings.get(category);

    if (!group) {
      return notFoundResult("Settings category", category, store.settings.keys());
    }

    const contents = group.contents.map(withNotes);

    if (category === "utilities") {
      return jsonResult({ ...group, contents, utilityModules: store.utilityModules });
    }

    return jsonResult({ ...group, contents });
  },
};
