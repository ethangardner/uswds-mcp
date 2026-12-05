import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import { SOURCE_PIN, USWDS_SOURCE_ROOT } from "../config.js";
import { ensurePinnedTree } from "../lib/pinned-tree.js";
import { extractUtilityClasses, UTILITY_PACKAGES } from "../lib/utility-css.js";
import type { UtilityClassTable } from "../types.js";

/** Where the generated class table lives; `src/loaders/utilities.ts` imports it. */
export const UTILITY_CLASSES_FILE = fileURLToPath(
  new URL("../data/utility-classes.json", import.meta.url),
);

/**
 * Compile each of the pinned USWDS utility packages with its default settings, and read the
 * classes it defines.
 *
 * @param sourceRoot - A USWDS checkout or pinned tree with `packages/`.
 */
export function compileUtilityClasses(sourceRoot = USWDS_SOURCE_ROOT): UtilityClassTable {
  const compile = (pkg: string) =>
    sass.compileString(`@use "${pkg}";`, {
      loadPaths: [path.join(sourceRoot, "packages")],
      style: "compressed",
      logger: sass.Logger.silent,
    }).css;
  return Object.fromEntries(
    UTILITY_PACKAGES.map((pkg) => [pkg, extractUtilityClasses(compile(pkg))]),
  );
}

/** The table as committed: one class per line, so a re-pin's diff shows each changed class. */
export function formatUtilityClasses(table: UtilityClassTable): string {
  const lines = (classes: UtilityClassTable[string]) =>
    classes.map((c) => `    ${JSON.stringify(c)}`).join(",\n");
  const packages = Object.entries(table).map(
    ([pkg, classes]) => `  ${JSON.stringify(pkg)}: [\n${lines(classes)}\n  ]`,
  );
  return `{\n${packages.join(",\n")}\n}\n`;
}

// Run with `npm run generate:utilities` after changing SOURCE_PIN.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await ensurePinnedTree(SOURCE_PIN, USWDS_SOURCE_ROOT);
  const table = compileUtilityClasses();
  await writeFile(UTILITY_CLASSES_FILE, formatUtilityClasses(table));
  const counts = Object.entries(table).map(([pkg, classes]) => `${classes.length} ${pkg}`);
  process.stdout.write(`Wrote ${counts.join(", ")} classes to ${UTILITY_CLASSES_FILE}\n`);
}
