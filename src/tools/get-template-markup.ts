import { z } from "zod";
import {
  errorResult,
  jsonResult,
  markupKindRedirectResult,
  notFoundResult,
  type ToolResult,
} from "../lib/tool-result.js";
import {
  devAssetNote,
  NoGoldenMarkupError,
  readGolden,
  resolveVariant,
  variantsOf,
} from "../golden/markup.js";
import { findComponent } from "../lib/component-lookup.js";
import { findTemplate, twigId } from "../lib/template-lookup.js";
import { templateSlugField } from "./get-template.js";
import { defineTool } from "../lib/tool-schema.js";

const schema = z.object({
  slug: templateSlugField,
  variant: z
    .string()
    .optional()
    .describe(
      "A variant id from availableVariants (e.g. 'usa-error~lang-es') or its end after " +
        "'~' ('lang-es'). Defaults to the template's base variant.",
    ),
});

export const getTemplateMarkupTool = defineTool({
  name: "get_template_markup",
  description:
    "Get the markup USWDS's own Twig template renders for a page or form template, to start " +
    "a page or composite form from instead of writing its structure from memory. Pass the " +
    "template slug (e.g. 'landing', 'documentation', '404', 'sign-in', 'address-form') and " +
    "optionally a variant from availableVariants (e.g. 'lang-es'). Keep the landmarks, " +
    "containers, grid and nesting as they are, and replace the sample content with your own.",
  schema,
  /**
   * Render one of the template's own variants from the server's USWDS source. A variant is
   * looked up only among the requested template's variants, so markup for another template is
   * never returned under this template's name.
   */
  async handler(args, store): Promise<ToolResult> {
    const { slug, variant } = args;

    const template = findTemplate(store.templates, slug);
    if (!template) {
      const component = findComponent(store.components, slug);
      if (component) {
        return markupKindRedirectResult(slug, "component", component.slug);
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
        uswdsVersion: store.uswdsVersion,
        markup: golden.markup,
        availableVariants: own,
        ...devAssetNote(golden.markup),
      });
    } catch (err) {
      if (err instanceof NoGoldenMarkupError) {
        return errorResult("No rendered markup is available for templates.");
      }
      return errorResult(err instanceof Error ? err.message : String(err));
    }
  },
});
