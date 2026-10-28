import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { getSourceRef } from "../lib/git-source.js";

// Individual component docs don't cover spacing/composition conventions for combining
// multiple instances (e.g. several fieldsets in one form). The real examples live in
// USWDS's own template fixtures, which aren't otherwise discoverable from get_component.
const RELATED_TEMPLATES: Record<string, Array<{ path: string; note: string }>> = {
  form: [
    {
      path: "packages/templates/usa-name-form.twig",
      note: "USWDS's own composition example — shows spacing conventions when combining multiple form sections",
    },
    {
      path: "packages/templates/usa-address-form.twig",
      note: "USWDS's own composition example for an address form with multiple fieldsets",
    },
  ],
};

const schema = z.object({
  slug: z
    .string()
    .describe(
      "Component slug, e.g. 'accordion', 'button', 'date-picker'. Use list_components to find slugs.",
    ),
});

export const getComponentTool = {
  name: "get_component",
  description:
    "Get complete documentation for a single USWDS component including guidance, variants, " +
    "SCSS settings, and package info. Pass the component slug (e.g. 'accordion', 'button'). " +
    "To write markup for the component, start from get_component_markup (USWDS's own render) " +
    "rather than from memory, and check the result with validate_markup.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug, e.g. 'accordion', 'button', 'date-picker'.",
      },
    },
    required: ["slug"],
  },
  async handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const component = store.components.get(slug);

    if (!component) {
      return notFoundResult("Component", slug, store.components.keys());
    }

    const relatedTemplates = RELATED_TEMPLATES[slug];

    const payload = {
      ...component,
      ...(relatedTemplates ? { relatedTemplates } : {}),
      _meta: {
        uswdsVersion: store.uswdsVersion,
        cdnBase: `https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist`,
        resolvedRef: await getSourceRef(),
      },
    };

    // Add annotation if component requires JavaScript
    if (component.jsInitialization?.requiresJs) {
      const initRequired = component.jsInitialization.requiresInitScript;
      const annotation =
        `⚠️ JAVASCRIPT REQUIRED: This component requires the USWDS JavaScript bundle.\n` +
        (initRequired
          ? `Load uswds-init.js in the <head> to prevent FOUC/CLS. Load uswds.min.js before </body>.\n`
          : `Load uswds.min.js before </body>.\n`) +
        `See the jsInitialization field for details.\n\n`;

      return {
        content: [
          { type: "text" as const, text: annotation },
          { type: "text" as const, text: JSON.stringify(payload, null, 2) },
        ],
      };
    }

    return jsonResult(payload);
  },
};
