import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Files kept out of the built package: test fixtures and review artifacts, and the page goldens. */
const TEST_ONLY = /(^|\/)(golden\/templates|golden-policy\.json|candidates|README\.md)$/;

/**
 * Copy the committed reference data into `dist`, replacing what was there. The component golden
 * renders and their index ship, because `get_component_markup` serves them; the page templates
 * (about 130 KB), the golden policy and the candidate specs are test and review artifacts.
 *
 * @param from Directory holding the source reference data.
 * @param to Directory the built package reads reference data from.
 */
export function copyReferenceData(from: string, to: string) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => !TEST_ONLY.test(path.relative(from, src).split(path.sep).join("/")),
  });
}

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

  copyReferenceData(from, to);
  copySpecs(path.join(root, "src/validator/specs"), path.join(root, "dist/validator/specs"));
  console.log(`copied reference data and specs to ${path.relative(root, path.dirname(to))}`);
}
