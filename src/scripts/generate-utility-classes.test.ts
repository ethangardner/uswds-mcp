import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import { USWDS_SOURCE_ROOT } from "../config.js";
import {
  compileUtilityClasses,
  formatUtilityClasses,
  UTILITY_CLASSES_FILE,
} from "./generate-utility-classes.js";

// Skipped until the server has fetched the pinned source once, like real-data.test.ts.
describe.skipIf(!existsSync(USWDS_SOURCE_ROOT))("the committed utility class table", () => {
  it("matches the pinned source; run `npm run generate:utilities` if it doesn't", async () => {
    const committed = await readFile(UTILITY_CLASSES_FILE, "utf8");

    expect(formatUtilityClasses(compileUtilityClasses())).toBe(committed);
  }, 60_000); // Compiling the Sass took 4-9 s here, and 22 s once on a cold, loaded machine.
});

describe("the build", () => {
  /** Each value import's specifier; `import type` is erased, so it can name anything. */
  const VALUE_IMPORT = /^(?:import|export)\s+(?!type\b)(?:[^"';]*\bfrom\s+)?["']([^"']+)["']/gm;
  const readJson = async (file: string) => JSON.parse(await readFile(file, "utf8"));

  it("imports no devDependency and no file tsconfig.build.json leaves out", async () => {
    const { exclude } = await readJson("tsconfig.build.json");
    const { devDependencies } = await readJson("package.json");
    const ignore = exclude.map((p: string) => (p.endsWith(".ts") ? p : `${p}/**`));
    const built = await glob("src/**/*.ts", { ignore, posix: true });
    // Every source the build skips, including files inside an excluded directory.
    const leftOut = new Set(
      (await glob("src/**/*.ts", { posix: true })).filter((file) => !built.includes(file)),
    );

    const offending = [];
    for (const file of built) {
      for (const [, specifier] of (await readFile(file, "utf8")).matchAll(VALUE_IMPORT)) {
        const target = specifier.startsWith(".")
          ? path.posix.join(path.posix.dirname(file), specifier).replace(/\.js$/, ".ts")
          : specifier
              .split("/")
              .slice(0, specifier.startsWith("@") ? 2 : 1)
              .join("/");
        if (leftOut.has(target) || target in devDependencies)
          offending.push(`${file}: ${specifier}`);
      }
    }

    expect(offending).toEqual([]);
  });
});
