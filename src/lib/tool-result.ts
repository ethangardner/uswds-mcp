import type { ZodError } from "zod";
import { releaseTag } from "../config.js";
import type { ContentStore } from "../types.js";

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

/** The `_meta` a guidance tool reports: the pinned release, and its tag in the uswds repo. */
export function versionMeta(store: ContentStore) {
  return { uswdsVersion: store.uswdsVersion, resolvedRef: releaseTag(store.uswdsVersion) };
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

const MARKUP_KINDS = {
  component: { noun: "a component", tool: "get_component_markup" },
  template: { noun: "a page or form template", tool: "get_template_markup" },
} as const;

/**
 * A slug resolved to the wrong kind of content for this markup tool, so point the caller at the
 * tool and slug that do return it.
 *
 * @param slug - The slug the caller passed.
 * @param actualKind - What the slug actually is; the other kind is what this tool returns.
 * @param otherSlug - The slug to pass to the other kind's markup tool.
 * @returns An error result naming what the slug is, what it isn't, and the tool and slug to use.
 */
export function markupKindRedirectResult(
  slug: string,
  actualKind: keyof typeof MARKUP_KINDS,
  otherSlug: string,
): ToolResult {
  const actual = MARKUP_KINDS[actualKind];
  const wrong = MARKUP_KINDS[actualKind === "component" ? "template" : "component"];
  return errorResult(
    `"${slug}" is ${actual.noun}, not ${wrong.noun}. ` +
      `Use ${actual.tool} with slug "${otherSlug}" for its markup.`,
  );
}
