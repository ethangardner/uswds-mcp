import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { getSourceRef, materializeTree, resolveCommit } from "../../lib/git-source.js";
import { USWDS_DATA_MAP, renderGolden, writeGolden } from "./render-golden.js";

/** Committed reference data lives in `src/validator/data/<ref>/`, regardless of src or dist. */
export const DATA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../src/validator/data",
);

/**
 * Generate all reference data for one USWDS ref into `<outRoot>/<ref>/`.
 *
 * @param ref - USWDS git ref; read from `USWDS_SOURCE_ROOT`, so the checkout's branch doesn't
 *   matter.
 * @returns The number of renders and failures, for logging.
 */
export async function generateReference(ref: string, outRoot = DATA_DIR) {
  const tree = await fs.mkdtemp(path.join(tmpdir(), "uswds-tree-"));
  try {
    await materializeTree(ref, ["packages"], tree);
    const golden = await renderGolden({
      root: tree,
      ref,
      commit: await resolveCommit(ref),
      dataMap: USWDS_DATA_MAP,
    });
    const written = await writeGolden(path.join(outRoot, ref, "golden"), golden);
    if (!written) console.error(`${ref}: render failures, kept the existing golden files`);
    return { renders: golden.index.entries.length, failures: golden.index.failures.length };
  } finally {
    await fs.rm(tree, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { ref: { type: "string" } } });
  const ref = values.ref ?? (await getSourceRef());
  const { renders, failures } = await generateReference(ref);
  console.log(`${ref}: ${renders} golden renders, ${failures} failures`);
  if (failures) process.exitCode = 1;
}
