import { describe, it, expect } from "vitest";
import { checkContrastTool } from "./check-contrast.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";

function ratioOf(foreground: string, background: string) {
  const result = checkContrastTool.handler({ foreground, background }, makeFixtureStore());
  return JSON.parse(result.content[0].text);
}

describe("checkContrastTool", () => {
  it("computes the exact WCAG contrast ratio for black on white (21:1)", () => {
    const payload = ratioOf("#000000", "#ffffff");
    expect(payload.ratio).toBe(21);
  });

  it("computes the exact ratio for the canonical WebAIM 'just clears AA' gray", () => {
    const payload = ratioOf("#767676", "#ffffff");
    expect(payload.ratio).toBe(4.54);
    expect(payload.normalText.aa).toBe(true);
    expect(payload.normalText.aaa).toBe(false);
  });

  it("distinguishes normal/large/UI-component pass thresholds for a mid-contrast pair", () => {
    const payload = ratioOf("#ff0000", "#ffffff");
    expect(payload.ratio).toBe(4);
    expect(payload.normalText.aa).toBe(false);
    expect(payload.largeText.aa).toBe(true);
    expect(payload.uiComponentsAndGraphics.aa).toBe(true);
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
