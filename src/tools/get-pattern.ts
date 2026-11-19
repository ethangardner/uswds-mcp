import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, notFoundResult } from "../lib/tool-result.js";
import { getSourceRefOrNull } from "../lib/git-source.js";

// Individual pattern docs don't cover spacing/composition conventions for combining
// multiple fieldsets/sections in one form. The real examples live in USWDS's own
// template fixtures, which aren't otherwise discoverable from get_pattern.
const RELATED_TEMPLATES: Record<string, Array<{ path: string; note: string }>> = {
  "patterns-create-a-user-profile-name": [
    {
      path: "packages/templates/usa-name-form.twig",
      note: "USWDS's own composition example — shows spacing conventions when combining multiple form sections",
    },
  ],
  "patterns-create-a-user-profile-address": [
    {
      path: "packages/templates/usa-address-form.twig",
      note: "USWDS's own composition example for an address form with multiple fieldsets",
    },
  ],
};

const schema = z.object({
  slug: z
    .string()
    .describe("Pattern slug derived from its permalink. Use list_patterns to find slugs."),
});

export const getPatternTool = {
  name: "get_pattern",
  description:
    "Get the full guidance document for a USWDS UX pattern including when to use, " +
    "do's and don'ts, accessibility guidance, conditional guidance items requiring " +
    "user decisions, and related components. If the response contains a " +
    "conditionalGuidance field, those items MUST be presented to the user before implementing.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Pattern slug. Use list_patterns to find slugs.",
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

    const relatedTemplates = RELATED_TEMPLATES[slug];

    const payload = {
      ...pattern,
      ...(relatedTemplates ? { relatedTemplates } : {}),
      _meta: { resolvedRef: await getSourceRefOrNull() },
    };

    // Add prominent annotation if conditional guidance exists
    const hasConditional = pattern.conditionalGuidance.length > 0;

    if (hasConditional) {
      const annotation = [
        `⚠️ CONDITIONAL GUIDANCE: This pattern contains ${pattern.conditionalGuidance.length} item(s) that require program-specific decisions.`,
        `You MUST present each item in the "conditionalGuidance" field to the user and get their input before implementing.`,
        `Do not assume answers to these questions.`,
        "",
      ].join("\n");

      return {
        content: [{ type: "text" as const, text: annotation + JSON.stringify(payload, null, 2) }],
      };
    }

    return jsonResult(payload);
  },
};
