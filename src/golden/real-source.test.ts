import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "node:fs";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { planRenders, renderCase, type RenderPlan } from "./render.js";
import { goldenMarkup } from "./markup.js";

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

  it("renders no Storybook-only button state class (hover, active, focus)", async () => {
    const offenders: string[] = [];
    for (const c of plan.cases) {
      const markup = await renderCase(USWDS_SOURCE_ROOT, c);
      if (
        /\busa-button--(?:hover|active|focus)\b|<\w+\b[^>]*\bclass="[^"]*\busa-button\b[^"]*\busa-focus\b/.test(
          markup,
        )
      )
        offenders.push(c.id);
    }

    expect(offenders).toEqual([]);
  });

  it("defaults usa-icon to the sizes example, not the full icon gallery", async () => {
    const golden = await goldenMarkup(USWDS_SOURCE_ROOT).readGolden("usa-icon");

    expect(golden.variant).toBe("usa-icon--sizes");
    expect(golden.markup.length).toBeLessThan(5_000);
  });
});
