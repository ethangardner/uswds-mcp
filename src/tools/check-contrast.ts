import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, errorResult } from "../lib/tool-result.js";

const HEX_PATTERN = /^#?[0-9a-fA-F]{6}$/;

function parseHex(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace(/^#/, "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

// WCAG 2.x relative luminance: https://www.w3.org/WAI/GL/wiki/Relative_luminance
function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(parseHex(hexA));
  const lumB = relativeLuminance(parseHex(hexB));
  const [lighter, darker] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (lighter + 0.05) / (darker + 0.05);
}

const schema = z.object({
  foreground: z
    .string()
    .regex(HEX_PATTERN, "Must be a 6-digit hex color, e.g. '#1b1b1b' or '1b1b1b'.")
    .describe("Foreground (text/icon/border) color as a 6-digit hex string, e.g. '#f0f0f0'."),
  background: z
    .string()
    .regex(HEX_PATTERN, "Must be a 6-digit hex color, e.g. '#1b1b1b' or '1b1b1b'.")
    .describe("Background color as a 6-digit hex string, e.g. '#171717'."),
});

export const checkContrastTool = {
  name: "check_contrast",
  description:
    "Compute the WCAG contrast ratio between two 6-digit hex colors and report AA/AAA pass/fail for " +
    "normal text (4.5:1 / 7:1), large text (3:1 / 4.5:1), and non-text UI components like borders/icons " +
    "(3:1). Use this to verify a custom color pairing (e.g. a dark-theme override) actually meets " +
    "accessibility requirements instead of eyeballing it.",
  inputSchema: {
    type: "object" as const,
    properties: {
      foreground: {
        type: "string",
        description: "Foreground (text/icon/border) color as a 6-digit hex string, e.g. '#f0f0f0'.",
      },
      background: {
        type: "string",
        description: "Background color as a 6-digit hex string, e.g. '#171717'.",
      },
    },
    required: ["foreground", "background"],
  },
  handler(args: unknown, _store: ContentStore) {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      return errorResult(parsed.error.issues.map((i) => i.message).join("; "));
    }
    const { foreground, background } = parsed.data;

    const ratio = contrastRatio(foreground, background);
    const round = (n: number) => Math.round(n * 100) / 100;

    return jsonResult({
      foreground,
      background,
      ratio: round(ratio),
      normalText: { aa: ratio >= 4.5, aaa: ratio >= 7, required: { aa: 4.5, aaa: 7 } },
      largeText: { aa: ratio >= 3, aaa: ratio >= 4.5, required: { aa: 3, aaa: 4.5 } },
      uiComponentsAndGraphics: { aa: ratio >= 3, required: { aa: 3 } },
    });
  },
};
