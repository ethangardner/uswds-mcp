import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Copy the spec JSON into `dist` next to the compiled loaders. tsc emits `index.js`, `schema.js`
 * and the other loader modules into this same directory, so only JSON is removed: the specs a
 * renamed or deleted source file would otherwise leave behind. Clearing the directory would
 * delete the loaders, and the built server would no longer start.
 *
 * @param from Directory holding the source specs.
 * @param to Directory the built package reads specs from.
 */
export function copySpecs(from: string, to: string) {
  const isJson = (file: string) => file.endsWith(".json");
  fs.mkdirSync(to, { recursive: true });
  for (const file of fs.readdirSync(to).filter(isJson)) fs.rmSync(path.join(to, file));
  for (const file of fs.readdirSync(from).filter(isJson)) {
    fs.copyFileSync(path.join(from, file), path.join(to, file));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const from = path.join(root, "src/validator/data");
  const to = path.join(root, "dist/validator/data");

  // Golden renders, their policy, candidate specs, and drift reports are review artifacts, not runtime data;
  // leaving them out keeps ~1.6 MB per ref out of dist/.
  const TEST_ONLY =
    /(^|\/)(golden|candidates|golden-policy\.json|drift\.json|drift\.md|README\.md)$/;

  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => !TEST_ONLY.test(path.relative(from, src).split(path.sep).join("/")),
  });
  copySpecs(path.join(root, "src/validator/specs"), path.join(root, "dist/validator/specs"));
  console.log(`copied reference data and specs to ${path.relative(root, path.dirname(to))}`);
}
