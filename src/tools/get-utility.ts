import { z } from "zod";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { defineTool } from "../lib/tool-schema.js";

const schema = z.object({
  slug: z.string().describe("Utility slug, e.g. 'border', 'color', 'flex'."),
});

export const getUtilityTool = defineTool({
  name: "get_utility",
  description:
    "Get full documentation for a specific USWDS CSS utility module including all available " +
    "utility variables and their responsive/state variants.",
  schema,
  handler(args, store) {
    const { slug } = args;
    const utility = store.utilities.get(slug.toLowerCase());

    if (!utility) {
      return notFoundResult("Utility", slug, store.utilities.keys());
    }

    return jsonResult(utility);
  },
});
