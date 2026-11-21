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

  it.each([
    [
      "an unknown category, listing the known ones",
      { category: "nope" },
      /spacing, typesetting\/size/,
    ],
    ["a missing category", {}, /^category: /],
  ])("refuses %s", (_label, args, message) => {
    const result = call(args);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(message);
  });
});
