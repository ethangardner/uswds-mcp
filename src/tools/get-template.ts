import { z } from "zod";
import { releaseTag } from "../config.js";
import { jsonResult, notFoundResult, type ToolResult } from "../lib/tool-result.js";
import { findTemplate } from "../lib/template-lookup.js";
import { defineTool } from "../lib/tool-schema.js";

/** The `slug` argument of the template tools. */
export const templateSlugField = z
  .string()
  .describe(
    "Template slug from search, e.g. 'landing', 'documentation', '404', " +
      "'address-form', 'sign-in'.",
  );

const schema = z.object({
  slug: templateSlugField,
});

export const getTemplateTool = defineTool({
  name: "get_template",
  description:
    "Get the guidance for a USWDS page or form template: about, when to use, usability, " +
    "accessibility, implementation, related, any additional sections, and the components it " +
    "uses. Pass the template slug (e.g. 'landing', 'documentation', '404', 'address-form', " +
    "'sign-in'). For its markup and variants, call get_template_markup.",
  schema,
  /** Return the template's guidance with the USWDS version and source ref it came from. */
  async handler(args, store): Promise<ToolResult> {
    const { slug } = args;

    const template = findTemplate(store.templates, slug);
    if (!template) return notFoundResult("Template", slug, store.templates.keys());

    return jsonResult({
      ...template,
      _meta: {
        uswdsVersion: store.uswdsVersion,
        resolvedRef: releaseTag(store.uswdsVersion),
      },
    });
  },
});
