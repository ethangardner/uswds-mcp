import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult } from "../lib/tool-result.js";
import { searchSource, getSourceRef } from "../lib/git-source.js";

const schema = z.object({
  query: z.string().describe("Text or basic regex pattern to search for in USWDS source files."),
  path: z
    .string()
    .optional()
    .describe(
      "Limit the search to a directory, e.g. 'packages/usa-accordion' or 'packages/uswds-core/src/styles'.",
    ),
  caseSensitive: z.boolean().optional().default(false),
  limit: z.number().int().min(1).max(200).optional().default(50),
});

export const searchUswdsSourceTool = {
  name: "search_uswds_source",
  description:
    "Search the contents of the USWDS source code (pinned to the latest stable release) for a string or " +
    "pattern, e.g. to find where a Sass variable, mixin, class, or JS function is defined or used. Returns " +
    "matching file paths, line numbers, and the matching line text.",
  inputSchema: {
    type: "object" as const,
    properties: {
      query: {
        type: "string",
        description: "Text or basic regex pattern to search for.",
      },
      path: {
        type: "string",
        description: "Limit the search to a directory, e.g. 'packages/usa-accordion'.",
      },
      caseSensitive: {
        type: "boolean",
        description: "Defaults to false (case-insensitive search).",
      },
      limit: {
        type: "number",
        description: "Max matches to return (1-200). Defaults to 50.",
      },
    },
    required: ["query"],
  },
  async handler(args: unknown, _store: ContentStore) {
    const { query, path, caseSensitive, limit } = schema.parse(args);

    const matches = await searchSource(query, path, !caseSensitive);

    return jsonResult({
      ref: await getSourceRef(),
      query,
      path: path ?? "",
      matchCount: matches.length,
      results: matches.slice(0, limit),
    });
  },
};
