import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "node:fs";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { planRenders, renderCase, type RenderPlan } from "./render.js";

// Where the fail-loudly checks live now that rendering degrades at runtime: with a USWDS clone,
// a release that needs a data map change fails here instead of quietly losing variants.
// Skipped until the server has fetched the pinned source once, like real-data.test.ts.
describe.skipIf(!existsSync(USWDS_SOURCE_ROOT))("rendering the real USWDS source", () => {
  let plan: RenderPlan;

  beforeAll(async () => {
    plan = await planRenders(USWDS_SOURCE_ROOT);
  });

  it("is fully covered by the data map at the pinned version", () => {
    expect(plan.problems).toEqual([]);
  });

  it("renders every planned case", async () => {
    const failed: string[] = [];
    for (const c of plan.cases)
      await renderCase(USWDS_SOURCE_ROOT, c).catch(() => failed.push(c.id));

    expect(plan.cases.length).toBeGreaterThan(100);
    expect(failed).toEqual([]);
  });
});
