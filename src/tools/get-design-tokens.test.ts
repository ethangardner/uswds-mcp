import { describe, it, expect } from "vitest";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { FIXTURE_TOKENS, makeFixtureStore } from "./test-support/fixture-store.js";

const call = (args: unknown) => getDesignTokensTool.handler(args, makeFixtureStore());

describe("getDesignTokensTool", () => {
  it("returns a category's YAML exactly as the site has it", () => {
    expect(call({ category: "typesetting/size" })).toEqual({
      content: [{ type: "text", text: FIXTURE_TOKENS["typesetting/size"] }],
    });
  });

  it("refuses an unknown category, listing the known ones", () => {
    const result = call({ category: "nope" });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/spacing, typesetting\/size/);
  });
});
