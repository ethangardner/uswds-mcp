import { z } from "zod";

/**
 * The validator's output contract. Agents and later sub-issues depend on these field names, so
 * change them only with a reviewed, versioned migration. `schemas/validation-report.schema.json`
 * is emitted from these schemas by `npm run schemas`.
 */

export const SeveritySchema = z.enum(["error", "warning", "info"]);

export const MessageSchema = z.object({
  ruleId: z.string().describe('Rule that produced the message, e.g. "no-dup-id" or "uswds/idref".'),
  severity: SeveritySchema,
  message: z.string().describe("What is wrong and what to write instead."),
  line: z.number().int().positive(),
  column: z.number().int().positive(),
  endLine: z.number().int().positive().optional(),
  endColumn: z.number().int().positive().optional(),
  selector: z.string().optional().describe("CSS selector for the offending element."),
  component: z.string().optional().describe('USWDS component, e.g. "accordion".'),
  part: z.string().optional().describe('Part of the component, e.g. "button".'),
  expected: z.string().optional().describe("Markup snippet showing the fix."),
  docsUrl: z.string().optional(),
  source: z.string().optional().describe("USWDS template path the expectation comes from."),
});

export const ReportSchema = z.object({
  valid: z.boolean().describe("True when there are no errors. Warnings and info don't count."),
  uswdsVersion: z.string().describe('USWDS ref the markup was checked against, e.g. "v3.14.0".'),
  format: z.enum(["html", "lit"]),
  summary: z.object({
    errors: z.number().int().nonnegative(),
    warnings: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
  }),
  messages: z.array(MessageSchema),
});

export type Severity = z.infer<typeof SeveritySchema>;
export type Message = z.infer<typeof MessageSchema>;
export type Report = z.infer<typeof ReportSchema>;
export type Format = Report["format"];
