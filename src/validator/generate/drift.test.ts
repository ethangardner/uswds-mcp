import { describe, it, expect } from "vitest";
import { computeDrift, renderDriftMarkdown, type DriftInput } from "./drift.js";

const entry = (id: string, sha256: string) => ({
  id,
  package: id.split("/")[0],
  template: `packages/${id.split("/")[0]}/src/${id.split("/")[1]}.twig`,
  contentFile: null,
  variant: id.split("/")[1],
  kind: "fragment" as const,
  sha256,
});

const input = (): DriftInput => ({
  from: {
    ref: "vA",
    golden: [
      entry("usa-card/usa-card", "1"),
      entry("usa-tag/usa-tag", "2"),
      entry("usa-old/usa-old", "3"),
    ],
    classes: ["usa-card", "usa-tag"],
    jsGenerated: ["usa-card__js"],
  },
  to: {
    ref: "vB",
    golden: [
      entry("usa-card/usa-card", "1-changed"),
      entry("usa-tag/usa-tag", "2"),
      entry("usa-new/usa-new", "4"),
    ],
    classes: ["usa-card", "usa-card--new", "usa-tag"],
    jsGenerated: ["usa-card__js"],
  },
  changedFiles: [
    "packages/usa-card/src/usa-card.twig",
    "packages/usa-card/src/styles/_usa-card.scss",
  ],
  specs: [
    { package: "usa-card", sources: ["packages/usa-card/src/usa-card.twig", "uswds-site/x.md"] },
    { package: "usa-tag", sources: ["packages/usa-tag/src/usa-tag.twig"] },
    { package: "usa-new", sources: ["packages/usa-new/src/usa-new.twig"] },
  ],
  suites: {
    golden: {
      passed: 2,
      failed: [{ id: "usa-card/usa-card", messages: ["uswds/class-known@3: x"] }],
    },
    mutations: { detected: 9, total: 10, missed: ["usa-card/usa-card: unwrap usa-card__header"] },
  },
});

describe("computeDrift", () => {
  it("lists exactly the changed, added, and removed renders, classes, and affected specs", () => {
    expect(computeDrift(input())).toEqual({
      from: "vA",
      to: "vB",
      renders: {
        added: ["usa-new/usa-new"],
        removed: ["usa-old/usa-old"],
        changed: ["usa-card/usa-card"],
      },
      classes: { added: { "usa-card": ["usa-card--new"] }, removed: {} },
      jsGenerated: { added: [], removed: [] },
      specs: {
        review: [
          {
            package: "usa-card",
            changed: ["packages/usa-card/src/usa-card.twig"],
            renders: ["usa-card/usa-card"],
          },
          { package: "usa-new", changed: [], renders: ["usa-new/usa-new"] },
        ],
        unchanged: ["usa-tag"],
      },
      suites: input().suites,
    });
  });

  it("is deterministic", () => {
    expect(renderDriftMarkdown(computeDrift(input()))).toBe(
      renderDriftMarkdown(computeDrift(input())),
    );
  });
});

describe("renderDriftMarkdown", () => {
  it("reads on its own: refs, specs to review with reasons, suite results", () => {
    const md = renderDriftMarkdown(computeDrift(input()));

    expect(md).toContain("# USWDS reference drift: vA → vB");
    expect(md).toContain("- **usa-card**: `packages/usa-card/src/usa-card.twig` changed;");
    expect(md).toContain("- **usa-new**: renders added, removed, or changed: `usa-new/usa-new`");
    expect(md).toContain("No review needed: usa-tag");
    expect(md).toContain("Golden suite: 2 passed, 1 failed");
    expect(md).toContain("`usa-card--new`");
    expect(md).toContain("9/10 detected");
  });
});
