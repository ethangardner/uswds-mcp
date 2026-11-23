import { z } from "zod";
import type { ContentStore } from "../types.js";
import {
  errorResult,
  invalidArgsResult,
  jsonResult,
  markupKindRedirectResult,
  notFoundResult,
  type ToolResult,
} from "../lib/tool-result.js";
import { NoGoldenMarkupError, readGolden, resolveVariant, variantsOf } from "../golden/markup.js";
import { findTemplate, twigId } from "../lib/template-lookup.js";
import { TEMPLATE_SLUG_PROPERTY } from "./get-template.js";

const schema = z.object({
  slug: z.string(),
  variant: z.string().optional(),
});

export const getTemplateMarkupTool = {
  name: "get_template_markup",
  description:
    "Get the markup USWDS's own Twig template renders for a page or form template, to start " +
    "a page or composite form from instead of writing its structure from memory. Pass the " +
    "template slug (e.g. 'landing', 'documentation', '404', 'sign-in', 'address-form') and " +
    "optionally a variant from availableVariants (e.g. 'lang-es'). Keep the landmarks, " +
    "containers, grid and nesting as they are, and replace the sample content with your own.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: TEMPLATE_SLUG_PROPERTY,
      variant: {
        type: "string",
        description:
          "A variant id from availableVariants (e.g. 'usa-error~lang-es') or its end after " +
          "'~' ('lang-es'). Defaults to the template's base variant.",
      },
    },
    required: ["slug"],
  },
  /**
   * Render one of the template's own variants from the server's USWDS source. A variant is
   * looked up only among the requested template's variants, so markup for another template is
   * never returned under this template's name.
   */
  async handler(args: unknown, store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) return invalidArgsResult(parsed.error);
    const { slug, variant } = parsed.data;

    const template = findTemplate(store.templates, slug);
    if (!template) {
      const component = store.components.get(slug);
      if (component) {
        return markupKindRedirectResult(
          slug,
          "a component",
          "a page or form template",
          "get_component_markup",
          component.slug,
        );
      }
      return notFoundResult("Template", slug, store.templates.keys());
    }

    try {
      const base = twigId(template);
      const own = (await variantsOf("templates")).filter(
        (id) => id === base || id.startsWith(`${base}~`),
      );
      const id = variant ? resolveVariant(base, own, variant) : base;
      if (!id) {
        return errorResult(
          `Template "${slug}" has no variant "${variant}". Available: ${own.join(", ")}.`,
        );
      }

      const golden = await readGolden("templates", { variant: id });
      return jsonResult({
        template: template.slug,
        variant: golden.variant,
        templateFile: golden.template,
        uswdsVersion: golden.ref,
        markup: golden.markup,
        availableVariants: own,
      });
    } catch (err) {
      if (err instanceof NoGoldenMarkupError) {
        return errorResult("No rendered markup is available for templates.");
      }
      return errorResult(err instanceof Error ? err.message : String(err));
    }
  },
};
