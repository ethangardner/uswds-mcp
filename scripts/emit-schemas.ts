import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ReportSchema } from "../src/validator/report.js";
import { ComponentSpecSchema } from "../src/validator/specs/schema.js";
import { DeprecationsFileSchema } from "../src/validator/specs/deprecations.js";
import { AnatomyBundleSchema } from "../src/validator/anatomy.js";

export const SCHEMAS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../schemas");

/**
 * Render every public contract as JSON Schema, keyed by file name under `schemas/`.
 * Kept separate from writing so a test can compare against the committed files.
 */
export function emitSchemas(): Record<string, string> {
  const schemas = {
    // Inline rather than `$ref`-wrapped: MCP requires an outputSchema with `type: "object"` at
    // its root, and validate_markup serves this file as its outputSchema.
    "validation-report.schema.json": {
      title: "ValidationReport",
      ...zodToJsonSchema(ReportSchema),
    },
    "component-spec.schema.json": {
      title: "ComponentSpec",
      ...zodToJsonSchema(ComponentSpecSchema),
    },
    "anatomy-bundle.schema.json": {
      title: "AnatomyBundle",
      ...zodToJsonSchema(AnatomyBundleSchema),
    },
    "deprecated.schema.json": { title: "Deprecations", ...zodToJsonSchema(DeprecationsFileSchema) },
  };
  return Object.fromEntries(
    Object.entries(schemas).map(([file, schema]) => [file, JSON.stringify(schema, null, 2) + "\n"]),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(SCHEMAS_DIR, { recursive: true });
  for (const [file, content] of Object.entries(emitSchemas())) {
    fs.writeFileSync(path.join(SCHEMAS_DIR, file), content);
    console.log(`wrote schemas/${file}`);
  }
}
