import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSpec, type ComponentSpec } from "./schema.js";

/** Spec files next to this module: `src/validator/specs/` or, after build, `dist/validator/specs/`. */
export const SPECS_DIR = fileURLToPath(new URL("./", import.meta.url));

let cached: SpecFile[] | undefined;

/** A validated spec and the file name (inside `SPECS_DIR`) it was read from. */
export interface SpecFile {
  file: string;
  spec: ComponentSpec;
}

/**
 * Every component spec with its file name, validated, sorted by file name, and cached for the
 * process.
 *
 * @throws If any spec is invalid, naming the file and field, so no rule runs on a bad spec.
 */
export function loadSpecFiles(): SpecFile[] {
  cached ??= fs
    .readdirSync(SPECS_DIR)
    // deprecated.json shares the directory but has its own schema (deprecations.ts).
    .filter((f) => f.endsWith(".json") && f !== "deprecated.json")
    .sort()
    .map((file) => ({
      file,
      spec: parseSpec(JSON.parse(fs.readFileSync(path.join(SPECS_DIR, file), "utf8")), file),
    }));
  return cached;
}

/** Every component spec, validated and sorted by file name; see `loadSpecFiles`. */
export function loadSpecs(): ComponentSpec[] {
  return loadSpecFiles().map((f) => f.spec);
}
