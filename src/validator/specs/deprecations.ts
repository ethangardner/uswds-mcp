import fs from "node:fs";
import { z } from "zod";

/**
 * One deprecated class or attribute, hand-curated in `deprecated.json`. Every entry cites where
 * USWDS records the deprecation; nothing unsourced belongs here.
 */
export const DeprecationSchema = z
  .object({
    class: z
      .string()
      .regex(/^usa-[a-z0-9_-]+$/)
      .optional(),
    attribute: z.string().optional(),
    /** USWDS version the deprecation took effect. */
    since: z.string().regex(/^\d+\.\d+\.\d+$/),
    /** What to write instead; omitted when USWDS names no replacement. */
    replacement: z.string().optional(),
    /** `<repo path>:<line>` or a uswds-site path where USWDS records the deprecation. */
    source: z.string().min(1),
  })
  .strict()
  .refine((d) => (d.class === undefined) !== (d.attribute === undefined), {
    message: "Give exactly one of class or attribute",
  });

export const DeprecationsFileSchema = z.object({
  $schema: z.string().optional(),
  deprecations: z.array(DeprecationSchema),
});

export type Deprecation = z.infer<typeof DeprecationSchema>;

let cached: Deprecation[] | undefined;

/**
 * The curated deprecations, validated on load.
 *
 * @throws If `deprecated.json` doesn't match the schema.
 */
export function loadDeprecations(): Deprecation[] {
  if (!cached) {
    const file = new URL("./deprecated.json", import.meta.url);
    const result = DeprecationsFileSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new Error(`deprecated.json: ${issue.path.join(".")}: ${issue.message}`);
    }
    cached = result.data.deprecations;
  }
  return cached;
}
