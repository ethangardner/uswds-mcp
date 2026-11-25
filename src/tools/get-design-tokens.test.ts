import { describe, it, expect } from "vitest";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { FIXTURE_TOKENS, makeFixtureStore } from "./test-support/fixture-store.js";

const call = (args: unknown) => getDesignTokensTool.run(args, makeFixtureStore());

describe("getDesignTokensTool", () => {
  it("returns a category's YAML exactly as the site has it", () => {
    expect(call({ category: "typesetting/size" })).toEqual({
      content: [{ type: "text", text: FIXTURE_TOKENS["typesetting/size"] }],
    });
  });

  it.each(["nope", "constructor", "__proto__", "toString"])(
    "refuses unknown category %s, listing the known ones, even when it's an Object.prototype key",
    (category) => {
      const result = call({ category });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/spacing, typesetting\/size/);
    },
  );
});
