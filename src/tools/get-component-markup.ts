import { z } from "zod";
import type { ContentStore } from "../types.js";
import { errorResult, jsonResult, notFoundResult, type ToolResult } from "../lib/tool-result.js";
import { NoGoldenMarkupError, readGolden } from "../golden/markup.js";
import { markupRequiresJs } from "../lib/js-requirements.js";
import { findTemplate } from "../lib/template-lookup.js";

const schema = z.object({
  slug: z.string(),
  variant: z.string().optional(),
});

export const getComponentMarkupTool = {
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
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug, e.g. 'accordion', 'alert', 'date-picker'.",
      },
      variant: {
        type: "string",
        description:
          "A variant id from availableVariants (e.g. 'usa-alert~error', 'usa-input--showcase') " +
          "or the end of one after its '~' or '--' ('error', 'showcase'). Defaults to the base " +
          "variant. An ambiguous end is rejected with the candidates; pass the full id.",
      },
    },
    required: ["slug"],
  },
  /** Render the component's variant from the server's USWDS source, at the pinned version. */
  async handler(args: unknown, store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      return errorResult(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
    const { slug, variant } = parsed.data;

    const component = store.components.get(slug);
    if (!component) {
      const template = findTemplate(store.templates, slug);
      if (template) {
        return errorResult(
          `"${slug}" is a page or form template, not a component. ` +
            `Use get_template_markup with slug "${template.slug}" for its markup.`,
        );
      }
      return notFoundResult("Component", slug, store.components.keys());
    }

    try {
      const golden = await readGolden(component.package, { variant });
      return jsonResult({
        component: slug,
        package: golden.package,
        variant: golden.variant,
        template: golden.template,
        uswdsVersion: golden.ref,
        markup: golden.markup,
        requiresJs:
          !!component.jsInitialization?.requiresJs ||
          (!!component.jsInitialization?.requiredWhen &&
            markupRequiresJs(golden.package, golden.markup)),
        availableVariants: golden.variants,
      });
    } catch (err) {
      if (err instanceof NoGoldenMarkupError) {
        const pkg = component.package ? ` (package ${component.package})` : "";
        return errorResult(
          `"${slug}" has no rendered markup${pkg}. Use get_component for its guidance.`,
        );
      }
      return errorResult(err instanceof Error ? err.message : String(err));
    }
  },
};
