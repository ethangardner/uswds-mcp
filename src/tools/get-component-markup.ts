import { z } from "zod";
import type { ContentStore } from "../types.js";
import { errorResult, jsonResult, notFoundResult, type ToolResult } from "../lib/tool-result.js";
import { goldenVariants, readGolden } from "../validator/golden-markup.js";
import { validate } from "../validator/index.js";

const schema = z.object({
  slug: z.string(),
  variant: z.string().optional(),
});

const KNOWN_FINDINGS_NOTE =
  "validate_markup reports these on this markup as USWDS's template writes it. Keep that part " +
  "as it is unless you changed it, rather than editing it to clear the finding.";

export const getComponentMarkupTool = {
  name: "get_component_markup",
  description:
    "Get the markup USWDS's own template renders for a component, to start from instead of " +
    "writing the component from memory. Pass the component slug (e.g. 'accordion', 'alert') and " +
    "optionally a variant (e.g. 'bordered', 'error'); the result lists the variants available. " +
    "Replace the sample text, ids and hrefs with your own content and keep the classes, nesting " +
    "and attributes as they are. Then check the result with validate_markup; `knownFindings` lists " +
    "what it already reports on USWDS's own markup.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug, e.g. 'accordion', 'alert', 'date-picker'.",
      },
      variant: {
        type: "string",
        description:
          "Variant id (e.g. 'usa-alert~error') or just its suffix ('error'). Defaults to the " +
          "base variant.",
      },
    },
    required: ["slug"],
  },
  async handler(args: unknown, store: ContentStore): Promise<ToolResult> {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      return errorResult(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
    const { slug, variant } = parsed.data;

    const component = store.components.get(slug);
    if (!component) return notFoundResult("Component", slug, store.components.keys());

    const availableVariants = goldenVariants(component.package);
    if (!availableVariants.length) {
      return errorResult(
        `"${slug}" has no golden markup (package ${component.package}). ` +
          "Use get_component_source for its template.",
      );
    }

    try {
      const golden = readGolden(component.package, variant);
      const knownFindings = (await validate(golden.markup)).messages
        .filter((m) => m.severity !== "info")
        .map(({ ruleId, severity, line, message }) => ({ ruleId, severity, line, message }));
      return jsonResult({
        component: slug,
        package: golden.package,
        variant: golden.variant,
        template: golden.template,
        uswdsVersion: golden.ref,
        markup: golden.markup,
        availableVariants,
        ...(knownFindings.length ? { knownFindings, note: KNOWN_FINDINGS_NOTE } : {}),
      });
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }
  },
};
