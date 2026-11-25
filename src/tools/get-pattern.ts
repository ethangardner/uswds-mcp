import { z } from "zod";
import { releaseTag } from "../config.js";
import type { ContentStore } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { PATTERN_RELATED_TEMPLATES } from "../lib/related-templates.js";

const schema = z.object({
  slug: z.string().describe("Pattern slug derived from its permalink. Use search to find slugs."),
});

export const getPatternTool = {
  name: "get_pattern",
  description:
    "Get the full guidance document for a USWDS UX pattern including when to use, " +
    "do's and don'ts, accessibility guidance, conditional guidance items requiring " +
    "user decisions, and related components. If the response contains a " +
    "conditionalGuidance field, confirm those items with the user before implementing " +
    "the parts of the pattern they affect.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Pattern slug. Use search to find slugs.",
      },
    },
    required: ["slug"],
  },
  async handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const pattern = store.patterns.get(slug);

    if (!pattern) {
      return notFoundResult("Pattern", slug, store.patterns.keys());
    }

    const relatedTemplates = PATTERN_RELATED_TEMPLATES[slug];

    const payload = {
      ...pattern,
      ...(relatedTemplates ? { relatedTemplates } : {}),
      _meta: { resolvedRef: releaseTag(store.uswdsVersion) },
    };

    // Add prominent annotation if conditional guidance exists
    const hasConditional = pattern.conditionalGuidance.length > 0;

    if (hasConditional) {
      const annotation = [
        `⚠️ CONDITIONAL GUIDANCE: This pattern contains ${pattern.conditionalGuidance.length} item(s) that require program-specific decisions.`,
        `The guidance leaves these decisions to the program implementing the pattern. Confirm each item in the "conditionalGuidance" field with the user before implementing the part of the pattern it affects, rather than assuming an answer.`,
        "",
      ].join("\n");

      return {
        content: [{ type: "text" as const, text: annotation + JSON.stringify(payload, null, 2) }],
      };
    }

    return jsonResult(payload);
  },
};
