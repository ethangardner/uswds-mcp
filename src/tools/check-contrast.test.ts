import { describe, it, expect } from "vitest";
import { checkContrastTool } from "./check-contrast.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

function ratioOf(foreground: string, background: string) {
  const result = checkContrastTool.handler({ foreground, background }, makeFixtureStore());
  return JSON.parse(result.content[0].text);
}

describe("checkContrastTool", () => {
  // Each row pins the ratio and every pass/fail flag. 0a0a0a's channels fall below the sRGB linear
  // threshold, and 005ea2, 1b1b1b and 565c65 would cross it if the threshold were mistyped;
  // 8d9297 and 777777 sit between the large-text and normal-text thresholds.
  it.each([
    ["000000", 21, { normalAA: true, normalAAA: true, largeAA: true, largeAAA: true }],
    ["0a0a0a", 19.8, { normalAA: true, normalAAA: true, largeAA: true, largeAAA: true }],
    ["1b1b1b", 17.22, { normalAA: true, normalAAA: true, largeAA: true, largeAAA: true }],
    ["565c65", 6.74, { normalAA: true, normalAAA: false, largeAA: true, largeAAA: true }],
    ["005ea2", 6.72, { normalAA: true, normalAAA: false, largeAA: true, largeAAA: true }],
    ["767676", 4.54, { normalAA: true, normalAAA: false, largeAA: true, largeAAA: true }],
    ["777777", 4.48, { normalAA: false, normalAAA: false, largeAA: true, largeAAA: false }],
    ["ff0000", 4, { normalAA: false, normalAAA: false, largeAA: true, largeAAA: false }],
    ["8d9297", 3.14, { normalAA: false, normalAAA: false, largeAA: true, largeAAA: false }],
  ])("#%s on white is %s:1", (foreground, ratio, flags) => {
    const payload = ratioOf(foreground, "ffffff");

    expect(payload.ratio).toBe(ratio);
    expect({
      normalAA: payload.normalText.aa,
      normalAAA: payload.normalText.aaa,
      largeAA: payload.largeText.aa,
      largeAAA: payload.largeText.aaa,
    }).toEqual(flags);
    expect(payload.uiComponentsAndGraphics.aa).toBe(flags.largeAA);
  });

  it("returns a ratio of exactly 1 for identical colors", () => {
    expect(ratioOf("#123456", "#123456").ratio).toBe(1);
  });

  it("is symmetric regardless of which color is foreground vs background", () => {
    expect(ratioOf("#767676", "#ffffff").ratio).toBe(ratioOf("#ffffff", "#767676").ratio);
  });

  it("accepts hex values with or without a leading #", () => {
    expect(ratioOf("767676", "ffffff").ratio).toBe(4.54);
  });

  it("returns an error result for invalid hex input instead of throwing", () => {
    const result = checkContrastTool.handler(
      { foreground: "red", background: "#fff" },
      makeFixtureStore(),
    );
    expect(result.isError).toBe(true);
  });

  it("returns an error result for a short hex code", () => {
    const result = checkContrastTool.handler(
      { foreground: "#123", background: "#ffffff" },
      makeFixtureStore(),
    );
    expect(result.isError).toBe(true);
  });
});
