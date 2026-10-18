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
});

export const validateMarkupTool = {
  name: "validate_markup",
  description:
    "Check HTML against USWDS: classes, roles, ARIA, ids, nesting, and semantics. Call this after " +
    "writing any USWDS markup, and before showing it to the user. Fix every error first, then " +
    "warnings. Each message has a line and column, and when available `expected` shows the " +
    "correct markup, `docsUrl` links the guidance, and `source` names the USWDS template it comes " +
    "from. Results are deterministic: the same markup always gives the same report, so re-run it " +
    "after each fix until `valid` is true. Custom elements (<usa-*> web components, <my-widget>) " +
    "are skipped with an info message; validate the markup they render separately.",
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
    const { markup, fragment, format } = parsed.data;
    const report = await validate(markup, { format, fragment });
    return { ...jsonResult(report), structuredContent: report };
  },
};
