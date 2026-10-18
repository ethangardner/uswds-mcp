import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "src/validator/data");
const to = path.join(root, "dist/validator/data");

// Golden renders and their policy are test fixtures, not runtime data; leaving them out keeps
// ~1.6 MB per ref out of dist/.
const TEST_ONLY = /(^|\/)(golden|golden-policy\.json|README\.md)$/;

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, {
  recursive: true,
  filter: (src) => !TEST_ONLY.test(path.relative(from, src).split(path.sep).join("/")),
});
console.log(`copied reference data to ${path.relative(root, to)}`);
