import { z } from "zod";
import type { ContentStore, DtcgToken } from "../types.js";
import { errorResult, invalidArgsResult, jsonResult, type ToolResult } from "../lib/tool-result.js";

export const TIERS = ["system", "theme", "state", "component"] as const;

/** The `tier` and `path` filters shared by the DTCG tools. */
export const dtcgFilterSchema = z.object({
  tier: z.enum(TIERS).optional(),
  path: z.string().min(1).optional(),
});

export const DTCG_FILTER_PROPERTIES = {
  tier: { type: "string", enum: [...TIERS], description: "Only tokens in this tier." },
  path: {
    type: "string",
    description: "A token path or a group prefix, e.g. 'color.primary' or 'button'.",
  },
};

/** True when `token` passes the optional `tier` and `path` filters (`path` is a token or a group). */
export const matchesFilter = (token: DtcgToken, { tier, path }: z.infer<typeof dtcgFilterSchema>) =>
  (!tier || token.tier === tier) &&
  (!path || token.path === path || token.path.startsWith(`${path}.`));

const schema = dtcgFilterSchema.extend({ sassVariable: z.string().optional() });

/**
 * Above this many matches the tool returns paths only. A full record averages about 200 bytes,
 * so this keeps a response near 10 KB; `{ path: "color" }` alone matches over 400 tokens.
 */
export const MAX_FULL_RESULTS = 50;

export const NOT_LOADED =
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
    "filter, returns each tier's top-level groups so you can narrow the next call. When more " +
    `than ${MAX_FULL_RESULTS} tokens match, only their paths are returned; narrow the path to ` +
    "get full records.",
  inputSchema: {
    type: "object" as const,
    properties: {
      ...DTCG_FILTER_PROPERTIES,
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
      const groups = new Map<string, Set<string>>();
      for (const t of tokens) {
        const tierKey = t.tier ?? "untiered";
        if (!groups.has(tierKey)) groups.set(tierKey, new Set());
        groups.get(tierKey)!.add(t.path.split(".")[0]);
      }
      return jsonResult({
        groups: Object.fromEntries([...groups].map(([k, v]) => [k, [...v]])),
      });
    }

    const matches = tokens.filter(
      (t) => matchesFilter(t, { tier, path }) && (!sassVariable || t.sassVariable === sassVariable),
    );
    if (matches.length === 0) {
      return errorResult(
        `No DTCG tokens match ${JSON.stringify(parsed.data)}. Call get_dtcg_tokens with no ` +
          "arguments to list each tier's groups. sassVariable must match exactly, including the $.",
      );
    }
    if (matches.length > MAX_FULL_RESULTS) {
      return jsonResult({
        count: matches.length,
        paths: matches.map((t) => t.path),
        note: `Too many matches to list in full. Call again with a narrower path, e.g. "${matches[0].path}".`,
      });
    }
    return jsonResult(matches);
  },
};
