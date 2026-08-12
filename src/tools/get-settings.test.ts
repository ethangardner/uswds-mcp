import { describe, it, expect } from "vitest";
import { getSettingsTool } from "./get-settings.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("getSettingsTool", () => {
  it("returns the settings group for a known category", () => {
    const result = getSettingsTool.handler({ category: "spacing" }, makeFixtureStore());
    const group = JSON.parse(result.content[0].text);

    expect(group.name).toBe("Spacing");
    expect(group.contents[0].var).toBe("$theme-spacing-unit");
  });

  it("includes the utility-modules table only for the 'utilities' category", () => {
    const result = getSettingsTool.handler({ category: "utilities" }, makeFixtureStore());
    const group = JSON.parse(result.content[0].text);

    expect(group.utilityModules).toEqual([{ name: "Border", base: "border", defaultSize: 1 }]);

    const colorResult = getSettingsTool.handler({ category: "color" }, makeFixtureStore());
    const colorGroup = JSON.parse(colorResult.content[0].text);
    expect(colorGroup.utilityModules).toBeUndefined();
  });

  it("merges hand-maintained notes for settings with known caveats", () => {
    const result = getSettingsTool.handler({ category: "color" }, makeFixtureStore());
    const group = JSON.parse(result.content[0].text);

    // $theme-color-primary-family has a hardcoded cascade note (src/lib/settings-notes.ts)
    expect(group.contents[0].notes?.[0]).toContain("does NOT cascade");
  });

  it("throws for a category outside the fixed enum", () => {
    expect(() => getSettingsTool.handler({ category: "bogus" }, makeFixtureStore())).toThrow();
  });
});
