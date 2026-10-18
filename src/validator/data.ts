import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ClassVocabulary } from "./generate/class-vocabulary.js";
import type { JsGenerated } from "./generate/js-generated.js";
import type { LifecycleStatus } from "./generate/lifecycle.js";

/**
 * Committed reference data, next to this module: `src/validator/data/` under tsx and vitest,
 * `dist/validator/data/` after `npm run build` (copied by `scripts/copy-data.ts`).
 */
export const DATA_DIR = fileURLToPath(new URL("./data/", import.meta.url));

export interface ReferenceData {
  ref: string;
  /** Commit the ref resolved to when the data was generated. */
  commit: string;
  classes: ClassVocabulary & Required<Pick<ClassVocabulary, "bemExceptions">>;
  /** Classes USWDS JavaScript creates at runtime, and the source markup to write instead. */
  jsGenerated: JsGenerated;
  /** uswds-site lifecycle status per package (`usa-input-mask` → "use with caution"). */
  lifecycle: Record<string, LifecycleStatus>;
}

let refsCache: string[] | undefined;

/**
 * Committed refs, oldest first by version number. The directory is read once per process
 * (the data is committed, not generated at runtime); each call returns a fresh copy.
 */
export function availableRefs(): string[] {
  refsCache ??= fs
    .readdirSync(DATA_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^v\d/.test(d.name))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return [...refsCache];
}

const cache = new Map<string, ReferenceData>();

const readJson = (ref: string, file: string) =>
  JSON.parse(fs.readFileSync(path.join(DATA_DIR, ref, file), "utf8"));

/**
 * Load the reference data for a ref, cached per ref for the life of the process.
 *
 * @param ref - A committed ref such as `v3.14.0`. Defaults to the newest committed ref.
 * @throws If `ref` isn't committed; the message lists the refs that are.
 */
export function loadReferenceData(ref?: string): ReferenceData {
  const refs = availableRefs();
  const wanted = ref ?? refs.at(-1);
  if (!wanted || !refs.includes(wanted)) {
    throw new Error(
      `No USWDS reference data for "${ref}". Available: ${refs.join(", ") || "none"}.`,
    );
  }
  let data = cache.get(wanted);
  if (!data) {
    const meta = readJson(wanted, "meta.json");
    data = {
      ref: meta.ref,
      commit: meta.commit,
      classes: readJson(wanted, "classes.json"),
      jsGenerated: readJson(wanted, "js-generated.json"),
      lifecycle: readJson(wanted, "lifecycle.json"),
    };
    cache.set(wanted, data);
  }
  return data;
}
