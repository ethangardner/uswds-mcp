import { z } from "zod";
import { releaseTag } from "../config.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { COMPONENT_RELATED_TEMPLATES } from "../lib/related-templates.js";
import { defineTool } from "../lib/tool-schema.js";
import { findComponent } from "../lib/component-lookup.js";

const schema = z.object({
  slug: z.string().describe("Component slug, e.g. 'accordion', 'button', 'date-picker'."),
});

export const getComponentTool = defineTool({
  name: "get_component",
  description:
    "Get complete documentation for a single USWDS component including guidance, variants, " +
    "SCSS settings, and package info. Pass the component slug (e.g. 'accordion', 'button'). " +
    "To write markup for the component, start from get_component_markup (USWDS's own render) " +
    "rather than from memory. For components that compose multi-field forms (e.g. form), " +
    "check the relatedTemplates field for full-page form templates.",
  schema,
  async handler(args, store) {
    const { slug } = args;
    const component = findComponent(store.components, slug);

    if (!component) {
      return notFoundResult("Component", slug, store.components.keys());
    }

    const relatedTemplates = COMPONENT_RELATED_TEMPLATES[component.slug];

    const payload = {
      ...component,
      ...(relatedTemplates ? { relatedTemplates } : {}),
      _meta: {
        uswdsVersion: store.uswdsVersion,
        cdnBase: `https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist`,
        resolvedRef: releaseTag(store.uswdsVersion),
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
});
