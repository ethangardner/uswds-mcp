import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_DIR, availableRefs } from "../src/validator/data.js";
import { diffSpec } from "../src/validator/generate/candidates.js";
import { loadSpecs } from "../src/validator/specs/index.js";
import { parseSpec } from "../src/validator/specs/schema.js";

/**
 * Compare committed specs with the newest ref's generated candidates and render the findings.
 * Read-only: specs stay human-approved, so nothing is written to src/validator/specs/.
 *
 * @param filter - A package or component to limit the report to.
 */
export function specsDiff(filter?: string, ref = availableRefs().at(-1)!): string {
  const dir = path.join(DATA_DIR, ref, "candidates");
  const lines: string[] = [];
  for (const spec of loadSpecs()) {
    if (filter && filter !== spec.package && filter !== spec.component) continue;
    const file = path.join(dir, `${spec.package}.json`);
    if (!fs.existsSync(file)) {
      lines.push(`## ${spec.package}`, "", "No golden renders, so no candidate to compare.", "");
      continue;
    }
    const candidate = parseSpec(JSON.parse(fs.readFileSync(file, "utf8")), file);
    const { missing, contradictions, unobservable } = diffSpec(spec, candidate);
    const section = (title: string, items: string[]) =>
      items.length ? [`${title}:`, ...items.map((i) => `- ${i}`)] : [];
    lines.push(
      `## ${spec.package}`,
      "",
      ...section("Contradicted by goldens (likely spec bugs)", contradictions),
      ...section("In every golden render, not in the spec (consider adding)", missing),
      ...section("Not observable in goldens", unobservable),
      ...(missing.length + contradictions.length + unobservable.length ? [] : ["Matches."]),
      "",
    );
  }
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(specsDiff(process.argv[2]));
}
