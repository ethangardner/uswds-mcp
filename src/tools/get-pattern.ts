import { z } from "zod";
import type { ContentStore } from "../types.js";

const schema = z.object({
  slug: z.string().describe(
    "Pattern slug derived from its permalink. Use list_patterns to find slugs."
  ),
});

export const getPatternTool = {
  name: "get_pattern",
  description:
    "Get the full guidance document for a USWDS UX pattern including when to use, " +
    "do's and don'ts, accessibility guidance, and related components.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Pattern slug. Use list_patterns to find slugs.",
      },
    },
    required: ["slug"],
  },
  handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const pattern = store.patterns.get(slug);

    if (!pattern) {
      const available = [...store.patterns.keys()].sort().join(", ");
      return {
        content: [
          {
            type: "text" as const,
            text: `Pattern "${slug}" not found. Available slugs: ${available}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [{ type: "text" as const, text: JSON.stringify(pattern, null, 2) }],
    };
  },
};
