import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, errorResult } from "../lib/tool-result.js";
import { searchSource, getSourceRef } from "../lib/git-source.js";

// Same slug -> package-name convention as get-component-source.ts.
function resolvePackageName(slug: string, store: ContentStore): string {
  const component = store.components.get(slug);
  if (component?.package) return component.package;
  return slug.startsWith("usa-") || slug.startsWith("uswds-") ? slug : `usa-${slug}`;
}

type Recolorability = "not-recolorable" | "recolorable-with-mask-support";

const CLASSIFICATION_NOTES: Record<Recolorability, string> = {
  "not-recolorable":
    "Icon is a static background-image pointing at an external SVG file with a fixed fill " +
    "color (no mask fallback). A CSS background-color/color override will silently do nothing. " +
    "To recolor: use `filter: invert()`/`brightness()`, or replace background-image with your " +
    "own data-URI SVG.",
  "recolorable-with-mask-support":
    "Icon uses USWDS's mask-image technique: recolorable via a plain `background-color` " +
    "override in any browser that supports CSS `mask` (this is the near-universal, evergreen-" +
    'browser code path, gated by `@supports (mask: url(""))` in the compiled CSS). Note the ' +
    "*base* declaration outside that @supports block is still a static, non-recolorable image " +
    "— that only matters for browsers without mask support.",
};

// Ordered so the more specific mixin names are checked before the mixins they wrap.
const MIXIN_PATTERNS: Array<{ pattern: string; classification: Recolorability }> = [
  { pattern: "place-icon(", classification: "recolorable-with-mask-support" },
  { pattern: "add-color-icon(", classification: "recolorable-with-mask-support" },
  { pattern: "add-icon(", classification: "not-recolorable" },
  { pattern: "display-icon(", classification: "not-recolorable" },
  { pattern: "add-background-svg(", classification: "not-recolorable" },
];

const schema = z.object({
  slug: z
    .string()
    .describe(
      "Component slug (e.g. 'banner', 'nav', 'select') or USWDS package name (e.g. 'usa-banner'). " +
        "Use list_components for doc slugs.",
    ),
});

export const getIconRecolorabilityTool = {
  name: "get_icon_recolorability",
  description:
    "For a USWDS component, find every icon mixin call site in its SCSS source and classify each as " +
    "CSS-recolorable (mask-image + background-color, works via a plain background-color override) or " +
    "not (a static background-image pointing at an external SVG with a hardcoded fill color, needing " +
    "filter/replacement instead). The same visual icon can use different techniques at different " +
    "breakpoints for the same component — check this before writing color overrides for any icon-" +
    "bearing component in a custom theme, or a background-color override may silently do nothing.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug (e.g. 'banner') or USWDS package name (e.g. 'usa-banner').",
      },
    },
    required: ["slug"],
  },
  async handler(args: unknown, store: ContentStore) {
    const { slug } = schema.parse(args);
    const pkg = resolvePackageName(slug, store);
    const pkgPath = `packages/${pkg}`;

    const allMatches = await Promise.all(
      MIXIN_PATTERNS.map(async ({ pattern, classification }) => {
        // git grep defaults to POSIX basic regex, where `(` is already literal
        // and `\(` opens an (unclosed, here) capture group — do not escape it.
        const matches = await searchSource(pattern, pkgPath, false);
        return matches.map((m) => ({ ...m, classification }));
      }),
    );

    const findings = allMatches
      .flat()
      .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

    if (findings.length === 0) {
      return errorResult(
        `No icon mixin call sites (place-icon/add-color-icon/add-icon/display-icon/add-background-svg) ` +
          `found in package "${pkg}" (resolved from slug "${slug}") at ${await getSourceRef()}. ` +
          `This component may not render any icons, or may reference them a different way — check ` +
          `get_component_source for its styles directly.`,
      );
    }

    return jsonResult({
      package: pkg,
      ref: await getSourceRef(),
      findings: findings.map(({ file, line, text, classification }) => ({
        file,
        line,
        text: text.trim(),
        classification,
      })),
      classificationNotes: CLASSIFICATION_NOTES,
    });
  },
};
