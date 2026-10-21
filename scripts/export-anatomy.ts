import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { anatomyIndex, getAnatomy } from "../src/validator/anatomy.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Write `<outRoot>/<ref>/<package>.json` for every component plus `index.json`.
 * Output is generated, not committed: it's deterministic from the committed reference data.
 *
 * Bundles are written to a sibling temp dir and swapped in only once all succeed, so a failure
 * part-way leaves the previous export intact.
 *
 * @param ref - USWDS ref; defaults to the newest committed ref.
 * @param outRoot - Directory that holds one folder per ref.
 * @returns The ref's output directory.
 */
export function exportAnatomy(ref?: string, outRoot = path.join(root, "exports")): string {
  const index = anatomyIndex(ref);
  const dir = path.join(outRoot, index.uswdsVersion);
  fs.mkdirSync(outRoot, { recursive: true });
  const staging = fs.mkdtempSync(path.join(outRoot, `.${index.uswdsVersion}-`));
  try {
    const write = (file: string, data: unknown) =>
      fs.writeFileSync(path.join(staging, file), JSON.stringify(data, null, 2) + "\n");
    for (const { package: pkg, file } of index.components)
      write(file, getAnatomy(pkg, index.uswdsVersion));
    write("index.json", index);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(staging, dir);
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { ref: { type: "string" } } });
  console.log(`wrote ${path.relative(root, exportAnatomy(values.ref))}`);
}
