import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { getSourceRef } from "../lib/git-source.js";
import { COMPONENT_RELATED_TEMPLATES } from "../lib/related-templates.js";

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
    "rather than from memory. For components that compose multi-field forms (e.g. form), " +
    "check the relatedTemplates field for full-page form templates.",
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

    const relatedTemplates = COMPONENT_RELATED_TEMPLATES[slug];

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
