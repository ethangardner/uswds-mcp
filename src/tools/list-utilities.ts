import type { ContentStore } from "../types.js";

export const listUtilitiesTool = {
  name: "list_utilities",
  description:
    "List all USWDS CSS utility modules with title, description, permalink, and utility variables. " +
    "Utilities are CSS helper classes for layout, color, spacing, typography, and more.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
  handler(_args: unknown, store: ContentStore) {
    const utilities = [...store.utilities.values()]
      .sort((a, b) => a.title.localeCompare(b.title));

    return {
      content: [{ type: "text" as const, text: JSON.stringify(utilities, null, 2) }],
    };
  },
};
