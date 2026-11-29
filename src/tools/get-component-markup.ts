import { z } from "zod";
import {
  errorResult,
  jsonResult,
  markupKindRedirectResult,
  notFoundResult,
  type ToolResult,
} from "../lib/tool-result.js";
import { devAssetNote, NoGoldenMarkupError, readGolden } from "../golden/markup.js";
import { markupRequiresJs } from "../lib/js-requirements.js";
import { findTemplate } from "../lib/template-lookup.js";
import { defineTool } from "../lib/tool-schema.js";
import { findComponent } from "../lib/component-lookup.js";

const schema = z.object({
  slug: z.string().describe("Component slug, e.g. 'accordion', 'alert', 'date-picker'."),
  variant: z
    .string()
    .optional()
    .describe(
      "A variant id from availableVariants (e.g. 'usa-alert~error', 'usa-input--showcase') " +
        "or the end of one after its '~' or '--' ('error', 'showcase'). Defaults to the base " +
        "variant. An ambiguous end is rejected with the candidates; pass the full id.",
    ),
});

export const getComponentMarkupTool = defineTool({
  name: "get_component_markup",
  description:
    "Get the markup USWDS's own template renders for a component, to start from instead of " +
    "writing the component from memory. Pass the component slug (e.g. 'accordion', 'alert') and " +
    "optionally a variant; the result lists the variants available as availableVariants, so pick " +
    "a variant from that list on a second call. A component that shows its states (such as " +
    "error or disabled) may have them only in a showcase variant: copy the part you need. " +
    "Replace the sample text, ids and hrefs with your own content and keep the classes, nesting " +
    "and attributes as they are. Set heading levels to fit the page's heading outline; the " +
    "sample's level is only what USWDS's template renders. A page has only one h1, so lower " +
    "an h1 in the sample if the page already has one.",
  schema,
  /** Render the component's variant from the server's USWDS source, at the pinned version. */
  async handler(args, store): Promise<ToolResult> {
    const { slug, variant } = args;

    const component = findComponent(store.components, slug);
    if (!component) {
      const template = findTemplate(store.templates, slug);
      if (template) {
        return markupKindRedirectResult(slug, "template", template.slug);
      }
      return notFoundResult("Component", slug, store.components.keys());
    }

    try {
      const golden = await readGolden(component.package, { variant });
      return jsonResult({
        component: component.slug,
        package: golden.package,
        variant: golden.variant,
        template: golden.template,
        uswdsVersion: store.uswdsVersion,
        markup: golden.markup,
        requiresJs: !!component.jsInitialization?.requiresJs || markupRequiresJs(golden.markup),
        availableVariants: golden.variants,
        ...devAssetNote(golden.markup),
      });
    } catch (err) {
      if (err instanceof NoGoldenMarkupError) {
        const pkg = component.package ? ` (package ${component.package})` : "";
        return errorResult(
          `"${component.slug}" has no rendered markup${pkg}. Use get_component for its guidance.`,
        );
      }
      return errorResult(err instanceof Error ? err.message : String(err));
    }
  },
});
