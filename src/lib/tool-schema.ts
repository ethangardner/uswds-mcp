import { z } from "zod";
import type { ContentStore } from "../types.js";
import { invalidArgsResult, type ToolResult } from "./tool-result.js";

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
 *
 * @param schema - The tool's argument schema.
 * @returns The JSON Schema object served as the tool's `inputSchema`.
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

/**
 * Define a read-only tool whose handler only ever sees validated arguments. The returned `run`
 * is the single way to call it: it checks the arguments against `schema`, applies its defaults,
 * and only then calls the handler, which isn't exposed so nothing can skip that step.
 *
 * @param def.schema - The tool's arguments: the source of its `inputSchema` and of validation.
 * @param def.handler - Receives the parsed arguments; may be sync or async.
 * @returns The tool, with `run(args, store)` returning an invalid-arguments error result instead
 *   of calling the handler when `args` don't match `schema`.
 */
export function defineTool<
  S extends z.ZodObject<z.ZodRawShape>,
  R extends ToolResult | Promise<ToolResult>,
>(def: {
  name: string;
  description: string;
  schema: S;
  handler: (args: z.output<S>, store: ContentStore) => R;
}) {
  const { handler, ...rest } = def;
  return {
    ...rest,
    inputSchema: toInputSchema(def.schema),
    annotations: READ_ONLY_ANNOTATIONS,
    run(args: unknown, store: ContentStore): R | ToolResult {
      const parsed = def.schema.safeParse(args);
      return parsed.success ? handler(parsed.data, store) : invalidArgsResult(parsed.error);
    },
  };
}
