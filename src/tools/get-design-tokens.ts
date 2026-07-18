import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult } from "../lib/tool-result.js";

const CATEGORIES = [
  "color",
  "spacing",
  "typography",
  "shadow",
  "opacity",
  "z-index",
  "flex",
  "conversion",
  "order",
  "special",
] as const;

const schema = z.object({
  category: z
    .enum(CATEGORIES)
    .describe(
      "Token category: color, spacing, typography, shadow, opacity, z-index, flex, " +
        "conversion, order, or special.",
    ),
  subCategory: z
    .string()
    .optional()
    .describe(
      "For color: 'basic' | 'grayscale' | 'state' | 'theme' | 'system'. " +
        "For typography: 'size' | 'family' | 'weight' | 'lineHeight' | 'letterSpacing' | " +
        "'measure' | 'stack' | 'meta'. " +
        "For spacing: 'positive' | 'negative'.",
    ),
  family: z
    .string()
    .optional()
    .describe(
      "For color system sub-category only: color family name e.g. 'red-cool', 'blue', 'green-cool'. " +
        "Vivid grades (tokens ending in 'v', e.g. 'blue-40v', 'red-warm-50v') are NOT nested inside " +
        "their base family — they live under a separate family named '<family>-vivid' " +
        "(e.g. family: 'blue-vivid' to get 'blue-40v', family: 'red-warm-vivid' to get 'red-warm-50v'). " +
        "Use this to resolve a vivid token to its literal hex value directly — do not guess it or look " +
        "for it in compiled CSS.",
    ),
});

export const getDesignTokensTool = {
  name: "get_design_tokens",
  description:
    "Get USWDS design tokens by category. Available categories: color, spacing, typography, " +
    "shadow, opacity, z-index, flex, conversion (unitless-number to Sass-unit token map), " +
    "order (flex/grid order tokens), special (one-off token/value pairs like 'auto', 'full', " +
    "'none' used across multiple utilities). For color, provide a subCategory to avoid large " +
    "responses (default returns basic/grayscale/state/theme only; use subCategory 'system' for " +
    "palette colors). To resolve a vivid-grade token like 'blue-40v' to its hex value, use " +
    "subCategory 'system' with family '<family>-vivid' (e.g. family: 'blue-vivid') — vivid grades " +
    "are stored under a separate '-vivid' family key, not nested inside the base family.",
  inputSchema: {
    type: "object" as const,
    properties: {
      category: {
        type: "string",
        enum: [...CATEGORIES],
        description: "Token category.",
      },
      subCategory: {
        type: "string",
        description:
          "Optional sub-category. For color: basic, grayscale, state, theme, system. " +
          "For typography: size, family, weight, lineHeight, letterSpacing, measure.",
      },
      family: {
        type: "string",
        description:
          "For color system sub-category only: color family name e.g. 'red-cool'. Vivid grades " +
          "('blue-40v', etc.) live under a separate family named '<family>-vivid', e.g. 'blue-vivid'.",
      },
    },
    required: ["category"],
  },
  handler(args: unknown, store: ContentStore) {
    const { category, subCategory, family } = schema.parse(args);

    let result: unknown;

    switch (category) {
      case "color": {
        const colorTokens = store.tokens.color;
        if (!subCategory) {
          // Return semantic categories only (omit system palette to keep response size manageable)
          const { basic, grayscale, state, theme, required } = colorTokens as Record<
            string,
            unknown
          >;
          result = { basic, grayscale, state, theme, required };
        } else if (subCategory === "system") {
          const system = colorTokens["system"] as Record<string, unknown> | undefined;
          if (!system) {
            result = { message: "No system colors found", available: Object.keys(colorTokens) };
          } else if (family) {
            result = {
              family,
              tokens:
                system[family] ??
                `Family "${family}" not found. Available: ${Object.keys(system).join(", ")}`,
            };
          } else {
            result = { availableFamilies: Object.keys(system) };
          }
        } else {
          result =
            colorTokens[subCategory] ??
            `Sub-category "${subCategory}" not found. Available: ${Object.keys(colorTokens).join(", ")}`;
        }
        break;
      }

      case "spacing": {
        const spacingTokens = store.tokens.spacing;
        result = subCategory
          ? (spacingTokens[subCategory] ??
            `Sub-category "${subCategory}" not found. Available: ${Object.keys(spacingTokens).join(", ")}`)
          : spacingTokens;
        break;
      }

      case "typography": {
        const typo = store.tokens.typography;
        result = subCategory
          ? (typo[subCategory] ??
            `Sub-category "${subCategory}" not found. Available: ${Object.keys(typo)
              .filter((k) => typo[k] !== null)
              .join(", ")}`)
          : typo;
        break;
      }

      case "shadow":
        result = store.tokens.shadow;
        break;
      case "opacity":
        result = store.tokens.opacity;
        break;
      case "z-index":
        result = store.tokens.zIndex;
        break;
      case "flex":
        result = store.tokens.flex;
        break;
      case "conversion":
        result = store.tokens.conversion;
        break;
      case "order":
        result = store.tokens.order;
        break;
      case "special":
        result = store.tokens.special;
        break;
    }

    return jsonResult(result);
  },
};
