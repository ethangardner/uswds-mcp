import fs from "node:fs";
import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, errorResult, type ToolResult } from "../lib/tool-result.js";
import { validate } from "../validator/index.js";

// Resolves to the repo's schemas/ from both src/tools/ (tsx) and dist/tools/ (built).
const outputSchema = JSON.parse(
  fs.readFileSync(new URL("../../schemas/validation-report.schema.json", import.meta.url), "utf8"),
);

const schema = z.object({
  markup: z.string(),
  format: z.enum(["auto", "html", "lit"]).default("auto"),
  fragment: z.boolean().default(true),
  uswdsVersion: z.string().optional(),
});

export const validateMarkupTool = {
  name: "validate_markup",
  description:
    "Check USWDS markup for real classes, BEM structure, component anatomy, ARIA, roles, id " +
    "references, landmarks, and markup USWDS JavaScript builds itself. Call this every time you " +
    "write or change USWDS markup (HTML, or Lit html`` templates), before showing it to the user. " +
    "Fix every error, then re-run until `valid` is true; address warnings next. Each message has a " +
    "line and column; when present, `expected` is the markup to write instead, `docsUrl` links the " +
    "guidance, and `source` names the USWDS template or file the rule comes from. Results are " +
    "deterministic: the same markup always gives the same report. Custom elements (<usa-*> web " +
    "components, <my-widget>) are skipped with an info message; validate the markup they render " +
    "separately.",
  inputSchema: {
    type: "object" as const,
    properties: {
      markup: { type: "string", description: "The markup to check." },
      format: {
        type: "string",
        enum: ["auto", "html", "lit"],
        description:
          'Input format. "lit" checks the Lit html`` templates in JS/TS source, with positions in that file. "auto" (default) reads content that imports lit and uses an html`` tag as lit, and anything else as HTML.',
      },
      uswdsVersion: {
        type: "string",
        description:
          'USWDS version the project uses, e.g. "v3.13.0". Defaults to the newest version the validator has data for. An unknown version returns an error listing the available ones.',
      },
      fragment: {
        type: "boolean",
        description:
          "True (default) for a snippet that sits inside a page; false for a whole document, " +
          "which must start with a doctype.",
      },
    },
    required: ["markup"],
  },
  outputSchema,
  async handler(args: unknown, _store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      return errorResult(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
    const { markup, fragment, format, uswdsVersion } = parsed.data;
    let report;
    try {
      report = await validate(markup, { format, fragment, uswdsVersion });
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }
    return { ...jsonResult(report), structuredContent: report };
  },
};
