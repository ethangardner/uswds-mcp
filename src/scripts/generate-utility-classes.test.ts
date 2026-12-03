import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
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
  }, 30_000); // Compiling the Sass takes about 3 s alone, and longer beside the rest of the suite.
});
