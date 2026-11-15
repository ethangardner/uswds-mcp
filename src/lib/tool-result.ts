import type { ZodError } from "zod";

// Must stay a `type` (object literal), not an `interface` — the MCP SDK's
// ServerResult union relies on the implicit index signature TS gives to
// object literal types, which named interfaces don't get.
export type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

export function jsonResult(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

export function textResult(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

export function errorResult(text: string): ToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

/**
 * An error result naming each argument that failed validation, so an agent can fix its call.
 *
 * @param error - The error from a failed `schema.safeParse(args)`.
 */
export function invalidArgsResult(error: ZodError): ToolResult {
  return errorResult(error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
}

export function notFoundResult(
  typeName: string,
  slug: string,
  available: Iterable<string>,
): ToolResult {
  return errorResult(
    `${typeName} "${slug}" not found. Available slugs: ${[...available].sort().join(", ")}`,
  );
}
