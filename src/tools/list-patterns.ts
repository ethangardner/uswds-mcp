import type { ContentStore } from "../types.js";

export const listPatternsTool = {
  name: "list_patterns",
  description:
    "List all USWDS UX patterns with title, user story, description, category, and URL. " +
    "Use this to discover patterns before calling get_pattern.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
  handler(_args: unknown, store: ContentStore) {
    const summaries = [...store.patterns.values()]
      .sort((a, b) => {
        const catCmp = (a.subCategory ?? "").localeCompare(b.subCategory ?? "");
        return catCmp !== 0 ? catCmp : a.title.localeCompare(b.title);
      })
      .map(({ slug, title, story, lead, permalink, category, subCategory }) => ({
        slug,
        title,
        story,
        lead,
        permalink,
        category,
        subCategory,
      }));

    return {
      content: [{ type: "text" as const, text: JSON.stringify(summaries, null, 2) }],
    };
  },
};
