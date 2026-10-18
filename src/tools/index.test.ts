import { describe, it, expect } from "vitest";
import { toListedTool, type Tool } from "./index.js";

const tool = (extra: Partial<Tool> = {}): Tool => ({
  name: "t",
  description: "d",
  inputSchema: { type: "object", properties: {} },
  handler: () => ({ content: [] }),
  ...extra,
});

describe("toListedTool", () => {
  it("omits outputSchema when the tool has none", () => {
    expect(toListedTool(tool())).toEqual({
      name: "t",
      description: "d",
      inputSchema: { type: "object", properties: {} },
    });
  });

  it("includes outputSchema when the tool defines one", () => {
    const outputSchema = { type: "object" as const, properties: { ok: { type: "boolean" } } };

    expect(toListedTool(tool({ outputSchema }))).toMatchObject({ outputSchema });
  });
});
