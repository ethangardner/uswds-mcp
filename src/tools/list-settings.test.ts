import { describe, it, expect } from "vitest";
import { listSettingsTool } from "./list-settings.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

describe("listSettingsTool", () => {
  it("returns settings group summaries sorted alphabetically by name", () => {
    const result = listSettingsTool.handler({}, makeFixtureStore());
    const groups = JSON.parse(result.content[0].text);

    expect(groups.map((g: { slug: string }) => g.slug)).toEqual([
      "color",
      "general",
      "spacing",
      "typography",
      "utilities",
    ]);
    expect(groups.every((g: { settingCount: number }) => g.settingCount === 1)).toBe(true);
  });
});
