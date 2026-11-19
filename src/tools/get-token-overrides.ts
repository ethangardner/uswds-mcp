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

/**
 * Above this many tokens the css format returns a note instead of the block. A declaration is
 * about 70 bytes, so 200 keeps a response near 14 KB and fits a whole theme (100) or
 * component (128) tier; the system tier (706) needs a path.
 */
export const MAX_CSS_RESULTS = 200;

/**
 * A note for a selection too large to list, naming the groups one level below `path` (or
 * the top-level groups) so the next call can narrow to one.
 */
function tooMany(paths: string[], max: number, listed: string, path?: string): string {
  const depth = path ? path.split(".").length + 1 : 1;
  const groups = [...new Set(paths.map((p) => p.split(".").slice(0, depth).join(".")))];
  return (
    `${paths.length} tokens selected; ${listed} only for ${max} or fewer. Pass a narrower ` +
    `path, one of: ${groups.map((g) => `"${g}"`).join(", ")}.`
  );
}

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
    "for the selected tokens, named as @uswds/tokens names them. It writes the fork's own " +
    "values, not a diff against anything, so pasting it changes nothing where @uswds/tokens is " +
    "already loaded; edit the values to override. Aliases stay var() references so " +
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
    if (format === "css" && family) {
      return errorResult("`family` applies only to format 'scss'; css has no size() calls.");
    }
    const tokens = [...store.dtcgTokens.values()].filter((t) => matchesFilter(t, filter));

    if (format === "css") {
      if (tokens.length === 0) {
        return errorResult(
          `No DTCG tokens match ${JSON.stringify(filter)}. Call get_dtcg_tokens with no ` +
            "arguments to list the groups.",
        );
      }
      if (tokens.length > MAX_CSS_RESULTS) {
        const paths = tokens.map((t) => t.path);
        const note = tooMany(paths, MAX_CSS_RESULTS, "the block is written", filter.path);
        return jsonResult({ format, count: tokens.length, note });
      }
      try {
        // `declarations` repeats the block line by line, so only the block is returned.
        const { code, requires } = buildCssDeclarations(tokens, store.dtcgTokens);
        return jsonResult({ format, code, requires });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : String(err));
      }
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
      const paths = functions.map((f) => f.token);
      const note = tooMany(paths, MAX_FULL_RESULTS, "function calls are listed", filter.path);
      return jsonResult({ format, ...rest, note });
    }
    return jsonResult({ format, ...rest, functions });
  },
};
