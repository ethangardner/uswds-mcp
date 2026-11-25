import { z } from "zod";
import { notFoundResult, type ToolResult } from "../lib/tool-result.js";
import { defineTool } from "../lib/tool-schema.js";

const schema = z.object({
  category: z
    .string()
    .min(1)
    .describe("A token category, e.g. 'spacing', 'color' or 'typesetting/size'."),
});

export const getDesignTokensTool = defineTool({
  name: "get_design_tokens",
  description:
    "Get one category of USWDS design tokens, as the USWDS site's YAML data lists them: each " +
    "token's name, as used in utility classes and Sass functions, and its value. Categories " +
    "include 'color', 'spacing', 'shadow', 'opacity', 'z-index', 'flex', 'order', 'special', " +
    "'conversion' and the typesetting ones, such as 'typesetting/size'. An unknown category " +
    "lists them all.",
  schema,
  /** Return the category's YAML text unchanged. */
  handler(args, store): ToolResult {
    const { category } = args;

    const yaml = store.tokens.get(category);
    if (yaml === undefined) return notFoundResult("Token category", category, store.tokens.keys());
    return { content: [{ type: "text", text: yaml }] };
  },
});
