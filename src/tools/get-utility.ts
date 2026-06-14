import { z } from "zod";
import type { ContentStore } from "../types.js";

const schema = z.object({
  slug: z.string().describe(
    "Utility slug, e.g. 'border', 'color', 'flex', 'margin-and-padding'. Use list_utilities to find slugs."
  ),
});

export const getUtilityTool = {
  name: "get_utility",
  description:
    "Get full documentation for a specific USWDS CSS utility module including all available " +
    "utility variables and their responsive/state variants.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Utility slug, e.g. 'border', 'color', 'flex'.",
      },
    },
    required: ["slug"],
  },
  handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const utility = store.utilities.get(slug);

    if (!utility) {
      const available = [...store.utilities.keys()].sort().join(", ");
      return {
        content: [
          {
            type: "text" as const,
            text: `Utility "${slug}" not found. Available slugs: ${available}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [{ type: "text" as const, text: JSON.stringify(utility, null, 2) }],
    };
  },
};
