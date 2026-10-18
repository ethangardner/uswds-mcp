import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { anatomyIndex, getAnatomy } from "../src/validator/anatomy.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Write `exports/<ref>/<package>.json` for every component plus `exports/<ref>/index.json`.
 * Output is generated, not committed: it's deterministic from the committed reference data.
 */
export function exportAnatomy(ref?: string): string {
  const index = anatomyIndex(ref);
  const dir = path.join(root, "exports", index.uswdsVersion);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const write = (file: string, data: unknown) =>
    fs.writeFileSync(path.join(dir, file), JSON.stringify(data, null, 2) + "\n");
  for (const { package: pkg, file } of index.components)
    write(file, getAnatomy(pkg, index.uswdsVersion));
  write("index.json", index);
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { ref: { type: "string" } } });
  console.log(`wrote ${path.relative(root, exportAnatomy(values.ref))}`);
}
