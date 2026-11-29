import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import { toInputSchema, defineTool } from "./tool-schema.js";
import { jsonResult } from "./tool-result.js";
import { makeFixtureStore } from "../tools/test-support/fixture-store.js";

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

describe("defineTool", () => {
  const schema = z.object({
    slug: z.string().describe("a slug"),
    limit: z.number().int().optional().default(10),
  });
  const build = () => {
    const handler = vi.fn((args: z.output<typeof schema>) => jsonResult(args));
    return { handler, tool: defineTool({ name: "t", description: "d", schema, handler }) };
  };
  const store = makeFixtureStore();

  it("hands the handler the parsed arguments, with defaults applied", () => {
    const { tool, handler } = build();

    tool.run({ slug: "a" }, store);

    expect(handler).toHaveBeenCalledWith({ slug: "a", limit: 10 }, store);
  });

  it("returns an error naming the field, without calling the handler, for invalid arguments", () => {
    const { tool, handler } = build();

    const result = tool.run({ slug: 1 }, store);

    expect(result).toMatchObject({
      isError: true,
      content: [{ text: expect.stringMatching(/^slug/) }],
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("derives inputSchema from the schema and marks the tool read-only", () => {
    const { tool } = build();

    expect(tool.inputSchema).toEqual(toInputSchema(schema));
    expect(tool.annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
  });

  it("doesn't expose the handler, so a call can't skip validation", () => {
    expect(build().tool).not.toHaveProperty("handler");
  });
});
