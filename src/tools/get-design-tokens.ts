import { z } from "zod";
import type { ContentStore } from "../types.js";
import { invalidArgsResult, notFoundResult, type ToolResult } from "../lib/tool-result.js";

const schema = z.object({ category: z.string().min(1) });

export const getDesignTokensTool = {
  name: "get_design_tokens",
  description:
    "Get one category of USWDS design tokens, as the USWDS site's YAML data lists them: each " +
    "token's name, as used in utility classes and Sass functions, and its value. Categories " +
    "include 'color', 'spacing', 'shadow', 'opacity', 'z-index', 'flex', 'order', 'special', " +
    "'conversion' and the typesetting ones, such as 'typesetting/size'. An unknown category " +
    "lists them all.",
  inputSchema: {
    type: "object" as const,
    properties: {
      category: {
        type: "string",
        description: "A token category, e.g. 'spacing', 'color' or 'typesetting/size'.",
      },
    },
    required: ["category"],
  },
  /** Return the category's YAML text unchanged. */
  handler(args: unknown, store: ContentStore): ToolResult {
    const parsed = schema.safeParse(args ?? {});
    if (!parsed.success) return invalidArgsResult(parsed.error);
    const { category } = parsed.data;

    const yaml = store.tokens.get(category);
    if (yaml === undefined) return notFoundResult("Token category", category, store.tokens.keys());
    return { content: [{ type: "text", text: yaml }] };
  },
};
