import { describe, it, expect } from "vitest";
import { getSetupTool } from "./get-setup.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getSetupTool", () => {
  it("returns setup guidance text templated with the store's USWDS version", () => {
    const result = getSetupTool.handler({}, makeFixtureStore());

    expect(result.content[0].text).toContain("USWDS Project Setup Guide");
    expect(result.content[0].text).toContain("3.9.0");
  });
});
