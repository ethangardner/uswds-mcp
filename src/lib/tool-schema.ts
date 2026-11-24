import { z } from "zod";

/** The MCP `tools/list` shape for one tool's arguments. */
export type JsonInputSchema = {
  type: "object";
  properties?: Record<string, unknown>;
  required?: string[];
};

/**
 * Derive a tool's `inputSchema` from its zod schema, so the two can't drift apart. Property
 * descriptions come from each field's `.describe()`.
 *
 * Uses zod's "input" shape, not its default "output" shape: a field that's
 * `.optional().default(...)` is still omittable by a caller, so it stays out of `required`
 * instead of being promoted into it the way the output (parsed) shape would.
 */
export function toInputSchema(schema: z.ZodObject<z.ZodRawShape>): JsonInputSchema {
  const result = z.toJSONSchema(schema, { io: "input" }) as JsonInputSchema & {
    $schema?: string;
  };
  delete result.$schema;
  return result;
}

/** Every tool here only reads USWDS reference data: no writes, no calls to other systems. */
export const READ_ONLY_ANNOTATIONS = { readOnlyHint: true, openWorldHint: false } as const;
