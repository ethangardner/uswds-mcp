import { z } from "zod";
import type { ContentStore } from "../types.js";
import { errorResult, invalidArgsResult, jsonResult, type ToolResult } from "../lib/tool-result.js";

const TIERS = ["system", "theme", "state", "component"] as const;

const schema = z.object({
  tier: z.enum(TIERS).optional(),
  path: z.string().optional(),
  sassVariable: z.string().optional(),
});

const NOT_LOADED =
  "No DTCG token package is loaded. Set USWDS_DTCG_TOKENS_ROOT to the package root (the folder " +
  "that contains tokens/, e.g. uswds-elements-fork/packages/tokens) and restart the server. If " +
  "it is already set, the server's stderr has the load error.";

export const getDtcgTokensTool = {
  name: "get_dtcg_tokens",
  description:
    "Look up tokens from the DTCG token package configured with USWDS_DTCG_TOKENS_ROOT (e.g. " +
    "USWDS Elements' @uswds/tokens). This is a different source from get_design_tokens, which " +
    "reads the official USWDS site. Each token has its dot path, tier (system, theme, state, " +
    "component), resolved value, the path it aliases, and the USWDS Sass variable it ports " +
    "(sassVariable). Filter by tier, by path (a group like 'color' or a token like " +
    "'color.primary'), or by an exact sassVariable such as '$theme-color-primary'. With no " +
    "filter, returns each tier's top-level groups so you can narrow the next call.",
  inputSchema: {
    type: "object" as const,
    properties: {
      tier: { type: "string", enum: [...TIERS], description: "Only tokens in this tier." },
      path: {
        type: "string",
        description: "A token path or a group prefix, e.g. 'color.primary' or 'button'.",
      },
      sassVariable: {
        type: "string",
        description: "The USWDS Sass variable a token ports, e.g. '$theme-color-primary'.",
      },
    },
  },
  /** Return the matching tokens, or a per-tier group index when no filter is given. */
  handler(args: unknown, store: ContentStore): ToolResult {
    const parsed = schema.safeParse(args);
    if (!parsed.success) return invalidArgsResult(parsed.error);
    if (!store.dtcgTokens) return errorResult(NOT_LOADED);

    const { tier, path, sassVariable } = parsed.data;
    const tokens = [...store.dtcgTokens.values()];

    if (!tier && !path && !sassVariable) {
      const groups: Record<string, string[]> = {};
      for (const t of tokens) {
        const list = (groups[t.tier ?? "untiered"] ??= []);
        const group = t.path.split(".")[0];
        if (!list.includes(group)) list.push(group);
      }
      return jsonResult({ groups });
    }

    return jsonResult(
      tokens.filter(
        (t) =>
          (!tier || t.tier === tier) &&
          (!path || t.path === path || t.path.startsWith(`${path}.`)) &&
          (!sassVariable || t.sassVariable === sassVariable),
      ),
    );
  },
};
