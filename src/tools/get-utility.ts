import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { toInputSchema, READ_ONLY_ANNOTATIONS } from "../lib/tool-schema.js";

const schema = z.object({
  slug: z.string().describe("Utility slug, e.g. 'border', 'color', 'flex'."),
});
type Args = z.infer<typeof schema>;

export const getUtilityTool = {
  name: "get_utility",
  description:
    "Get full documentation for a specific USWDS CSS utility module including all available " +
    "utility variables and their responsive/state variants.",
  schema,
  inputSchema: toInputSchema(schema),
  annotations: READ_ONLY_ANNOTATIONS,
  handler(args: Args, store: ContentStore) {
    const { slug } = args;
    const utility = store.utilities.get(slug);

    if (!utility) {
      return notFoundResult("Utility", slug, store.utilities.keys());
    }

    return jsonResult(utility);
  },
};
