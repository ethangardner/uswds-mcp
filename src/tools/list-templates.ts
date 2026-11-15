import { z } from "zod";
import { TEMPLATE_CATEGORIES, type ContentStore } from "../types.js";
import { invalidArgsResult, jsonResult, type ToolResult } from "../lib/tool-result.js";

const schema = z.object({
  category: z.enum(TEMPLATE_CATEGORIES).optional(),
});

export const listTemplatesTool = {
  name: "list_templates",
  description:
    "List all USWDS page and form templates with slug, title, category, summary, and URL. " +
    "Use this to find page skeletons (e.g. landing, documentation, 404) and composite forms " +
    "(e.g. address-form, sign-in-form) before calling get_template or get_template_markup.",
  inputSchema: {
    type: "object" as const,
    properties: {
      category: {
        type: "string",
        enum: [...TEMPLATE_CATEGORIES],
        description: "Only list templates in this category.",
      },
    },
    required: [],
  },
  /** Summaries sorted by category, then title. */
  handler(args: unknown, store: ContentStore): ToolResult {
    const parsed = schema.safeParse(args ?? {});
    if (!parsed.success) return invalidArgsResult(parsed.error);
    const { category } = parsed.data;

    const templates = [...store.templates.values()]
      .filter((t) => !category || t.category === category)
      .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title))
      .map(({ slug, title, lead, permalink, category, package: pkg }) => ({
        slug,
        title,
        lead,
        permalink,
        category,
        ...(pkg ? { package: pkg } : {}),
      }));

    return jsonResult(templates);
  },
};
