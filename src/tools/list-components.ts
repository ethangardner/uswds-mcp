import type { ContentStore } from "../types.js";

export const listComponentsTool = {
  name: "list_components",
  description:
    "List all USWDS components with name, description, npm package, status, and URL. " +
    "Use this to discover available components before calling get_component.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
  handler(_args: unknown, store: ContentStore) {
    const summaries = [...store.components.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(({ slug, title, lead, package: pkg, status, permalink }) => ({
        slug,
        title,
        lead,
        package: pkg,
        status,
        permalink,
      }));

    return {
      content: [{ type: "text" as const, text: JSON.stringify(summaries, null, 2) }],
    };
  },
};
