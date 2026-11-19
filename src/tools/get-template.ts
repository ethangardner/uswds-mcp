import { z } from "zod";
import type { ContentStore } from "../types.js";
import {
  invalidArgsResult,
  jsonResult,
  notFoundResult,
  type ToolResult,
} from "../lib/tool-result.js";
import { getSourceRefOrNull } from "../lib/git-source.js";
import { findTemplate } from "../lib/template-lookup.js";

/** The `slug` argument of the template tools. */
export const TEMPLATE_SLUG_PROPERTY = {
  type: "string",
  description:
    "Template slug from list_templates, e.g. 'landing', 'documentation', '404', " +
    "'address-form', 'sign-in'.",
};

const schema = z.object({
  slug: z.string(),
});

export const getTemplateTool = {
  name: "get_template",
  description:
    "Get the guidance for a USWDS page or form template: about, when to use, usability, " +
    "accessibility, implementation, related, any additional sections, and the components it " +
    "uses. Pass the template slug (e.g. 'landing', 'documentation', '404', 'address-form', " +
    "'sign-in'). For its markup and variants, call get_template_markup.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: TEMPLATE_SLUG_PROPERTY,
    },
    required: ["slug"],
  },
  /** Return the template's guidance with the USWDS version and source ref it came from. */
  async handler(args: unknown, store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) return invalidArgsResult(parsed.error);
    const { slug } = parsed.data;

    const template = findTemplate(store.templates, slug);
    if (!template) return notFoundResult("Template", slug, store.templates.keys());

    return jsonResult({
      ...template,
      _meta: {
        uswdsVersion: store.uswdsVersion,
        resolvedRef: await getSourceRefOrNull(),
      },
    });
  },
};
