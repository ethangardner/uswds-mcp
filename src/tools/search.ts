import { z } from "zod";
import { search } from "../lib/search-index.js";
import { jsonResult } from "../lib/tool-result.js";
import { CONTENT_TYPES, type ContentStore } from "../types.js";

const SEARCH_TYPES = [...CONTENT_TYPES, "all"] as const;

const schema = z.object({
  query: z
    .string()
    .describe("Search keywords, e.g. 'navigation menu', 'form validation', 'file upload'."),
  type: z.enum(SEARCH_TYPES).optional().default("all"),
  limit: z.number().int().min(1).max(20).optional().default(10),
});

export const searchTool = {
  name: "search",
  description:
    "Search across all USWDS documentation — components, templates, patterns, and utilities — by " +
    "keyword. Returns ranked results with excerpts. Useful for discovering what USWDS offers for " +
    "a given use case.",
  inputSchema: {
    type: "object" as const,
    properties: {
      query: {
        type: "string",
        description: "Search keywords.",
      },
      type: {
        type: "string",
        enum: [...SEARCH_TYPES],
        description: "Filter by content type. Defaults to 'all'.",
      },
      limit: {
        type: "number",
        description: "Max results to return (1-20). Defaults to 10.",
      },
    },
    required: ["query"],
  },
  handler(args: unknown, store: ContentStore) {
    const { query, type, limit } = schema.parse(args);
    const results = search(store.searchIndex, query, type, limit);
    return jsonResult(results);
  },
};
