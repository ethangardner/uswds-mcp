import { z } from "zod";
import type { ContentStore } from "../types.js";

const schema = z.object({
  slug: z.string().describe(
    "Component slug, e.g. 'accordion', 'button', 'date-picker'. Use list_components to find slugs."
  ),
});

export const getComponentTool = {
  name: "get_component",
  description:
    "Get complete documentation for a single USWDS component including guidance, variants, " +
    "SCSS settings, and package info. Pass the component slug (e.g. 'accordion', 'button').",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug, e.g. 'accordion', 'button', 'date-picker'.",
      },
    },
    required: ["slug"],
  },
  handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const component = store.components.get(slug);

    if (!component) {
      const available = [...store.components.keys()].sort().join(", ");
      return {
        content: [
          {
            type: "text" as const,
            text: `Component "${slug}" not found. Available slugs: ${available}`,
          },
        ],
        isError: true,
      };
    }

    const payload = {
      ...component,
      _meta: {
        uswdsVersion: store.uswdsVersion,
        cdnBase: `https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist`,
      },
    };

    return {
      content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    };
  },
};
