import { z } from "zod";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { defineTool } from "../lib/tool-schema.js";

const schema = z.object({
  slug: z.string().describe("Utility slug, e.g. 'border', 'color', 'flex'."),
});

export const getUtilityTool = defineTool({
  name: "get_utility",
  description:
    "Get one USWDS CSS utility module: its utilities, and every class it provides, grouped by " +
    "the responsive and state prefixes they take (e.g. `tablet:`, `hover:`). A class whose only " +
    "rule is its plain `.class` selector is given as that rule's declarations; any other class " +
    "lists each rule's selector, declarations and enclosing at-rules. Classes are as USWDS " +
    "compiles them with default settings; a project's settings can turn some off.",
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
