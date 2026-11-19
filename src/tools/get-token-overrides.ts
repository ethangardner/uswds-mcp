import { z } from "zod";
import type { ContentStore } from "../types.js";
import { errorResult, invalidArgsResult, jsonResult, type ToolResult } from "../lib/tool-result.js";
import { buildSassOverrides } from "../lib/dtcg-to-sass.js";
import { buildCssDeclarations } from "../lib/dtcg-to-css.js";
import { loadSettingDefaults } from "../lib/uswds-setting-defaults.js";
import {
  DTCG_FILTER_PROPERTIES,
  MAX_FULL_RESULTS,
  NOT_LOADED,
  dtcgFilterSchema,
  matchesFilter,
} from "./get-dtcg-tokens.js";

const FORMATS = ["scss", "css"] as const;

/** The font roles and types size() and line-height() accept (uswds-core `$project-cap-heights`). */
const FAMILIES = [
  "ui",
  "heading",
  "body",
  "code",
  "alt",
  "sans",
  "serif",
  "mono",
  "cond",
  "icon",
  "lang",
  "base",
] as const;

const schema = dtcgFilterSchema.extend({
  format: z.enum(FORMATS),
  family: z.enum(FAMILIES).optional(),
});

export const getTokenOverridesTool = {
  name: "get_token_overrides",
  description:
    "Turn the DTCG tokens from USWDS_DTCG_TOKENS_ROOT (see get_dtcg_tokens) into code for the " +
    "project you're working in. Pick `format` from the project and the user's preference.\n" +
    "- 'scss': for a Sass project that compiles official USWDS (@uswds/uswds and sass in " +
    'package.json, `@use "uswds"` in its styles). Prefer it there unless the user asks for CSS ' +
    'variables. Returns a `@use "uswds" with (...)` block of the $theme-* settings whose values ' +
    'differ from the USWDS defaults, plus the USWDS function call for each token (color("primary"), ' +
    'units(2), radius("md")) to use in custom styles instead of raw hex or rem values. Fork values ' +
    "with no USWDS token are not emitted; the USWDS default applies and they are listed in " +
    "`fallbacks`, with a warning when the fork's value differs from that default. Pass `family` " +
    "(a font role or type such as 'body' or 'sans') to get size() and line-height() calls; USWDS " +
    "scales those by the family's cap height, so they return a different number than the token's " +
    "raw value by design. A tier or path filter limits the function calls and the @use block to " +
    "those tokens; build a project's block from an unfiltered call, since Sass configures a " +
    "module only once per compilation.\n" +
    "- 'css': for a project themed with CSS custom properties (USWDS Elements, @uswds/tokens, or a " +
    "Sass project whose author wants runtime variables). Returns a `:root { --usa-*: … }` block " +
    "for the selected tokens, named as @uswds/tokens names them. Aliases stay var() references so " +
    "overrides flow through the tiers; `requires` lists referenced properties the block doesn't " +
    "declare, which @uswds/tokens CSS provides. Select tokens with tier or path. Compiled official " +
    "USWDS CSS doesn't read --usa-* properties, so in an official-USWDS project the author must " +
    "use them with var() in their own styles.",
  inputSchema: {
    type: "object" as const,
    properties: {
      format: {
        type: "string",
        enum: [...FORMATS],
        description:
          "'scss' for USWDS settings and function calls; 'css' for --usa-* custom properties.",
      },
      ...DTCG_FILTER_PROPERTIES,
      family: {
        type: "string",
        enum: [...FAMILIES],
        description:
          "scss only: font role or type for size() and line-height() calls, e.g. 'body'.",
      },
    },
    required: ["format"],
  },
  /** Return the selected DTCG tokens as USWDS Sass or as --usa-* custom properties. */
  async handler(args: unknown, store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) return invalidArgsResult(parsed.error);
    if (!store.dtcgTokens) return errorResult(NOT_LOADED);

    const { format, family, ...filter } = parsed.data;
    const tokens = [...store.dtcgTokens.values()].filter((t) => matchesFilter(t, filter));

    if (format === "css") {
      if (tokens.length === 0) {
        return errorResult(
          `No DTCG tokens match ${JSON.stringify(filter)}. Call get_dtcg_tokens with no ` +
            "arguments to list the groups.",
        );
      }
      if (tokens.length > MAX_FULL_RESULTS) {
        return jsonResult({
          format,
          count: tokens.length,
          note:
            `${tokens.length} tokens selected; the block is written for ${MAX_FULL_RESULTS} or ` +
            'fewer. Pass a tier or a narrower path, e.g. "button".',
        });
      }
      return jsonResult({ format, ...buildCssDeclarations(tokens, store.dtcgTokens) });
    }

    let defaults: Map<string, string>;
    try {
      defaults = await loadSettingDefaults();
    } catch (err) {
      return errorResult(
        "Couldn't read the USWDS setting defaults from the source checkout " +
          `(USWDS_SOURCE_ROOT): ${String(err)}`,
      );
    }

    const { functions, ...rest } = buildSassOverrides(tokens, defaults, family);
    if (functions.length === 0 && rest.warnings.length === 0) {
      return errorResult(
        `No theme, state or component tokens match ${JSON.stringify(filter)}, so there are no ` +
          "USWDS settings to compare. Call get_dtcg_tokens with no arguments to list the groups.",
      );
    }
    if (functions.length > MAX_FULL_RESULTS) {
      return jsonResult({
        format,
        ...rest,
        note:
          `${functions.length} tokens selected; function calls are listed only for ` +
          `${MAX_FULL_RESULTS} or fewer. Pass a tier or a narrower path, e.g. "button".`,
      });
    }
    return jsonResult({ format, ...rest, functions });
  },
};
