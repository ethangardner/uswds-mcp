import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { assertSiteRoot } from "./config.js";
import { writeTree } from "./lib/test-support/file-tree.js";

let base: string;

beforeAll(async () => {
  base = await writeTree({
    "valid/_components/.keep": "",
    "no-components/.keep": "",
    "components-is-a-file/_components": "",
  });
});

afterAll(() => rm(base, { recursive: true, force: true }));

describe("assertSiteRoot", () => {
  it.each(["missing", "no-components", "components-is-a-file"])(
    "names USWDS_SITE_ROOT and the path when the root is %s",
    async (dir) => {
      const root = path.join(base, dir);

      const err = await assertSiteRoot(root).catch((e: Error) => e);

      expect(err?.message).toContain("USWDS_SITE_ROOT");
      expect(err?.message).toContain(root);
    },
  );

  it("accepts a uswds-site checkout", async () => {
    await expect(assertSiteRoot(path.join(base, "valid"))).resolves.toBeUndefined();
  });
});
