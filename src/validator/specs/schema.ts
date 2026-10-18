import { z } from "zod";

/**
 * The component spec format: a framework-neutral anatomy of one USWDS component, hand-authored
 * from its Twig template and accessibility guidance. Rules enforce it; the web components
 * conversion reads it as anatomy. Nothing here assumes light DOM. Emitted as
 * `schemas/component-spec.schema.json` by `npm run schemas`.
 */

const TAG = z.string().regex(/^[a-z][a-z0-9-]*$/, "Must be a lowercase HTML tag name");
const PART_NAME = z.string().regex(/^[a-z][a-zA-Z0-9]*$/, "Must be a camelCase part name");

export const AttributeRuleSchema = z
  .object({
    required: z.boolean().optional(),
    /** Allowed values; the first is used in `expected` snippets. */
    values: z.array(z.string()).min(1).optional(),
    forbidden: z.boolean().optional(),
    /** The attribute's value must be the id of an element that is this part (#45). */
    idref: PART_NAME.optional(),
    /** Why, in a sentence agents can act on, e.g. "USWDS JavaScript sets it." */
    reason: z.string().optional(),
    /** Apply the rule only on these tags, for parts allowed on several (`<button>` or `<a>`). */
    elements: z.array(TAG).min(1).optional(),
    /** Waive `required` when the element wraps one of these tags (an implicit label has no `for`). */
    unlessContains: z.array(TAG).min(1).optional(),
  })
  .strict();

export const PartSchema = z
  .object({
    class: z.string().regex(/^usa-[a-z0-9_-]+$/, "Must be a usa-* class"),
    element: z.array(TAG).min(1).describe("Allowed tags; the first is used in `expected`."),
    description: z.string().optional(),
    attributes: z.record(z.string(), AttributeRuleSchema).optional(),
    /** ARIA attributes, enforced by uswds/aria-contract (#46). */
    aria: z.record(z.string().regex(/^aria-[a-z]+$/), AttributeRuleSchema).optional(),
    /** Enforced by uswds/role-contract (#46). */
    role: z
      .object({
        required: z.string().optional(),
        /** Roles the guidance permits; any other explicit role is reported. */
        allowed: z.array(z.string()).optional(),
        forbidden: z.array(z.string()).optional(),
      })
      .strict()
      .optional(),
    id: z.enum(["required", "optional"]).optional(),
    parent: z
      .object({ part: PART_NAME, direct: z.boolean().default(true) })
      .strict()
      .optional(),
    /**
     * The part that must be this element's previous element sibling, for markup USWDS styles with
     * sibling selectors (`.usa-checkbox__input + .usa-checkbox__label`).
     */
    previousSibling: PART_NAME.optional(),
    /**
     * Descendants matched by CSS selector rather than by part, for elements USWDS JavaScript finds
     * by tag (`querySelector("select")`) and throws without. `reason` should cite the throw.
     */
    requiredElements: z
      .array(
        z
          .object({
            selector: z.string(),
            min: z.number().int().min(1).default(1),
            reason: z.string(),
          })
          .strict(),
      )
      .optional(),
    /** Parts that must appear somewhere inside this one. */
    requiredChildren: z.array(PART_NAME).optional(),
    /** Enforced by uswds/landmark-semantics (#47). */
    landmark: z
      .object({ element: TAG, accessibleName: z.enum(["required", "optional"]) })
      .strict()
      .optional(),
    /**
     * Classes of other components that reuse this part inside their own structure, such as
     * `usa-banner__button` on the banner's `usa-accordion__button`. An element that also has one
     * of these classes is checked against that component's spec instead.
     */
    composedBy: z.array(z.string()).optional(),
  })
  .strict();

export const ComponentSpecSchema = z
  .object({
    $schema: z.string().optional(),
    /** True for candidates derived from golden renders (#61); committed specs are human-reviewed. */
    generated: z.boolean().optional(),
    component: z.string().regex(/^[a-z][a-z0-9-]*$/),
    // Partial packages are prefixed with "_" (_usa-password).
    package: z.string().regex(/^_?usa-[a-z0-9-]+$/),
    /** Path on designsystem.digital.gov, e.g. "/components/accordion/". */
    docs: z.string().startsWith("/"),
    /** USWDS templates and guidance this spec was derived from; the first is cited in messages. */
    sources: z.array(z.string()).min(1),
    parts: z.record(PART_NAME, PartSchema),
  })
  .strict()
  .superRefine((spec, ctx) => {
    const parts = new Set(Object.keys(spec.parts));
    const check = (name: string | undefined, path: (string | number)[]) => {
      if (name !== undefined && !parts.has(name)) {
        ctx.addIssue({ code: "custom", path, message: `Unknown part "${name}"` });
      }
    };
    for (const [name, part] of Object.entries(spec.parts)) {
      if (part.landmark && !part.element.includes(part.landmark.element)) {
        // component-structure defers the element check to landmark-semantics for these parts.
        ctx.addIssue({
          code: "custom",
          path: ["parts", name, "landmark", "element"],
          message: `Landmark element "${part.landmark.element}" must be one of the part's allowed elements`,
        });
      }
      check(part.parent?.part, ["parts", name, "parent", "part"]);
      check(part.previousSibling, ["parts", name, "previousSibling"]);
      part.requiredChildren?.forEach((c, i) => check(c, ["parts", name, "requiredChildren", i]));
      for (const group of ["attributes", "aria"] as const) {
        for (const [attr, rule] of Object.entries(part[group] ?? {})) {
          check(rule.idref, ["parts", name, group, attr, "idref"]);
        }
      }
    }
  });

export type ComponentSpec = z.infer<typeof ComponentSpecSchema>;
export type Part = z.infer<typeof PartSchema>;
export type AttributeRule = z.infer<typeof AttributeRuleSchema>;

/**
 * Validate a parsed spec file.
 *
 * @throws An error naming the file and the first invalid field, e.g.
 *   `accordion.json: parts.button.parent.part: Unknown part "x"`.
 */
export function parseSpec(data: unknown, file: string): ComponentSpec {
  const result = ComponentSpecSchema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${file}: ${issue.path.join(".")}: ${issue.message}`);
  }
  return result.data;
}
