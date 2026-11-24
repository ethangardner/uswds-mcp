import { describe, it, expect } from "vitest";
import { z } from "zod";
import { toInputSchema, READ_ONLY_ANNOTATIONS } from "./tool-schema.js";

describe("toInputSchema", () => {
  it("derives type, properties, descriptions and required from the zod schema", () => {
    const schema = z.object({
      slug: z.string().describe("a slug"),
      variant: z.string().optional().describe("a variant"),
    });

    expect(toInputSchema(schema)).toEqual({
      type: "object",
      properties: {
        slug: { type: "string", description: "a slug" },
        variant: { type: "string", description: "a variant" },
      },
      required: ["slug"],
    });
  });

  it("keeps an optional field with a default out of required, since a caller may still omit it", () => {
    const schema = z.object({
      limit: z.number().int().min(1).max(20).optional().default(10).describe("a limit"),
    });

    const result = toInputSchema(schema);

    expect(result.required).toBeUndefined();
    expect(result.properties!.limit).toMatchObject({ default: 10, minimum: 1, maximum: 20 });
  });

  it("drops the $schema key zod adds, since the MCP SDK's inputSchema doesn't declare one", () => {
    const schema = z.object({ slug: z.string() });

    expect(toInputSchema(schema)).not.toHaveProperty("$schema");
  });
});

describe("READ_ONLY_ANNOTATIONS", () => {
  it("marks a tool as read-only and not reaching outside this server's own data", () => {
    expect(READ_ONLY_ANNOTATIONS).toEqual({ readOnlyHint: true, openWorldHint: false });
  });
});
