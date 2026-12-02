import { z } from "zod";
import { releaseTag } from "../config.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { defineTool } from "../lib/tool-schema.js";

const schema = z.object({
  slug: z
    .string()
    .describe(
      "Color guidance page slug from search, e.g. 'overview', 'theme-tokens', or 'system-tokens'.",
    ),
});

export const getColorGuidanceTool = defineTool({
  name: "get_color_guidance",
  description:
    "Get one USWDS color design-token guidance page by slug, including the guidance for choosing " +
    "accessible color pairs. Use search with type 'color-guidance' to find page slugs.",
  schema,
  handler({ slug }, store) {
    const page = store.colorGuidance.get(slug.toLowerCase());
    if (!page) return notFoundResult("Color guidance", slug, store.colorGuidance.keys());

    return jsonResult({
      ...page,
      _meta: {
        uswdsVersion: store.uswdsVersion,
        resolvedRef: releaseTag(store.uswdsVersion),
      },
    });
  },
});
