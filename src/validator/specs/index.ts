import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSpec, type ComponentSpec } from "./schema.js";

/** Spec files next to this module: `src/validator/specs/` or, after build, `dist/validator/specs/`. */
export const SPECS_DIR = fileURLToPath(new URL("./", import.meta.url));

let cached: ComponentSpec[] | undefined;

/**
 * Every component spec, validated, sorted by component, and cached for the process.
 *
 * @throws If any spec is invalid, naming the file and field, so no rule runs on a bad spec.
 */
export function loadSpecs(): ComponentSpec[] {
  cached ??= fs
    .readdirSync(SPECS_DIR)
    // deprecated.json shares the directory but has its own schema (deprecations.ts).
    .filter((f) => f.endsWith(".json") && f !== "deprecated.json")
    .sort()
    .map((f) => parseSpec(JSON.parse(fs.readFileSync(path.join(SPECS_DIR, f), "utf8")), f));
  return cached;
}
