import { describe, it, expect } from "vitest";
import { listUtilitiesTool } from "./list-utilities.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("listUtilitiesTool", () => {
  it("returns full utility entries (not just summaries)", () => {
    const result = listUtilitiesTool.handler({}, makeFixtureStore());
    const utilities = JSON.parse(result.content[0].text);

    expect(utilities).toHaveLength(1);
    expect(utilities[0].slug).toBe("border");
    expect(utilities[0].utilities[0].var).toBe("$theme-border-width");
  });
});
