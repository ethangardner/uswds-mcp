import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "node:fs";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { getSourceRef, resolveSourceCommit } from "../lib/git-source.js";
import { packagesTree } from "./source-tree.js";
import { planRenders, renderCase, type RenderPlan } from "./render.js";

// Where the fail-loudly checks live now that rendering degrades at runtime: with a USWDS clone,
// a release that needs a data map change fails here instead of quietly losing variants.
// Skipped without a clone, like real-data.test.ts.
describe.skipIf(!existsSync(USWDS_SOURCE_ROOT))("rendering the real USWDS source", () => {
  let root: string;
  let plan: RenderPlan;

  beforeAll(async () => {
    root = await packagesTree(await resolveSourceCommit());
    plan = await planRenders(root);
  });

  it("is fully covered by the data map at the source ref", async () => {
    expect({ ref: await getSourceRef(), problems: plan.problems }).toEqual({
      ref: expect.any(String),
      problems: [],
    });
  });

  it("renders every planned case", async () => {
    const failed: string[] = [];
    for (const c of plan.cases) await renderCase(root, c).catch(() => failed.push(c.id));

    expect(plan.cases.length).toBeGreaterThan(100);
    expect(failed).toEqual([]);
  });
});
