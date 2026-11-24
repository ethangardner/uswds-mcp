import { z } from "zod";
import { search } from "../lib/search-index.js";
import { LISTINGS } from "../lib/listings.js";
import { jsonResult } from "../lib/tool-result.js";
import { CONTENT_TYPES, type ContentStore } from "../types.js";
import { toInputSchema, READ_ONLY_ANNOTATIONS } from "../lib/tool-schema.js";

const SEARCH_TYPES = [...CONTENT_TYPES, "all"] as const;

const schema = z.object({
  query: z
    .string()
    .optional()
    .default("")
    .describe("Search keywords, e.g. 'navigation menu', 'file upload'. Omit to list every item."),
  type: z
    .enum(SEARCH_TYPES)
    .optional()
    .default("all")
    .describe("Filter by content type. Defaults to 'all'."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .default(10)
    .describe("Max ranked results for a query, 1-20. Defaults to 10. Listing returns every item."),
});
type Args = z.infer<typeof schema>;

export const searchTool = {
  name: "search",
  description:
    "Search USWDS components, templates, patterns, and utilities by keyword, or list them. With a " +
    "query, returns up to `limit` ranked results with excerpts. Without one, lists every item of " +
    "`type`, keyed by type: summaries, except that type 'utility' lists full entries with their " +
    "classes. Use the slugs with get_component, get_template, get_pattern or get_utility.",
  schema,
  inputSchema: toInputSchema(schema),
  annotations: READ_ONLY_ANNOTATIONS,
  handler(args: Args, store: ContentStore) {
    const { query, type, limit } = args;
    if (!query.trim()) {
      const types = type === "all" ? CONTENT_TYPES : [type];
      return jsonResult(
        Object.fromEntries(types.map((t) => [t, LISTINGS[t](store, type === "all")])),
      );
    }
    return jsonResult(search(store.searchIndex, query, type, limit));
  },
};
