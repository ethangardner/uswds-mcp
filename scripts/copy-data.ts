import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "src/validator/data");
const to = path.join(root, "dist/validator/data");
const specs = {
  from: path.join(root, "src/validator/specs"),
  to: path.join(root, "dist/validator/specs"),
};

// Golden renders and their policy are test fixtures, not runtime data; leaving them out keeps
// ~1.6 MB per ref out of dist/.
const TEST_ONLY = /(^|\/)(golden|golden-policy\.json|README\.md)$/;

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, {
  recursive: true,
  filter: (src) => !TEST_ONLY.test(path.relative(from, src).split(path.sep).join("/")),
});
fs.rmSync(specs.to, { recursive: true, force: true });
fs.mkdirSync(specs.to, { recursive: true });
for (const file of fs.readdirSync(specs.from).filter((f) => f.endsWith(".json"))) {
  fs.copyFileSync(path.join(specs.from, file), path.join(specs.to, file));
}
console.log(`copied reference data and specs to ${path.relative(root, path.dirname(to))}`);
