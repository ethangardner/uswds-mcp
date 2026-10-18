import { describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LIFECYCLE_FILE, USWDS_SOURCE_ROOT } from "../config.js";
import { availableRefs, loadReferenceData, DATA_DIR } from "./data.js";
import { generateReference } from "./generate/index.js";
import type { GoldenIndex } from "./generate/render-golden.js";
import { parseSpec } from "./specs/schema.js";

describe("loadReferenceData", () => {
  it("defaults to the newest committed ref", () => {
    expect(loadReferenceData().ref).toBe(availableRefs().at(-1));
  });

  it("caches per ref", () => {
    expect(loadReferenceData("v3.14.0")).toBe(loadReferenceData("v3.14.0"));
  });

  it("reads no directory after the first call", () => {
    loadReferenceData();
    const readdir = vi.spyOn(fsSync, "readdirSync");
    try {
      loadReferenceData();
      loadReferenceData("v3.14.0");
      expect(readdir).not.toHaveBeenCalled();
    } finally {
      readdir.mockRestore();
    }
  });

  it("throws on an unknown ref, listing the available ones", () => {
    expect(() => loadReferenceData("v0.0.0")).toThrow(/v0\.0\.0.*v3\.14\.0/);
  });

  it("exposes the class vocabulary", () => {
    const { classes } = loadReferenceData();

    expect(classes.all).toContain("usa-accordion__heading");
    expect(classes.blocks["usa-accordion"].elements).toContain("heading");
  });
});

describe.each(availableRefs())("committed data for %s", (ref) => {
  it("has candidate specs that are schema-valid and marked generated", async () => {
    const dir = path.join(DATA_DIR, ref, "candidates");
    const files = await fs.readdir(dir);

    expect(files.length).toBeGreaterThan(30);
    for (const file of files) {
      const spec = parseSpec(JSON.parse(await fs.readFile(path.join(dir, file), "utf8")), file);
      expect(spec.generated, file).toBe(true);
    }
  });

  it("has a sha256 in golden/index.json matching every golden file", async () => {
    const golden = path.join(DATA_DIR, ref, "golden");
    const index: GoldenIndex = JSON.parse(
      await fs.readFile(path.join(golden, "index.json"), "utf8"),
    );

    for (const entry of index.entries) {
      const html = await fs.readFile(path.join(golden, `${entry.id}.html`));
      expect(createHash("sha256").update(html).digest("hex"), entry.id).toBe(entry.sha256);
    }
  });
});

describe("compiled CSS cross-check", () => {
  const { ref, classes } = loadReferenceData();
  const has = (cls: string, source: string) => classes.sources[cls].includes(source as never);
  const blockOf = (selector: string) => selector.match(/usa-[a-z0-9-]+?(?=__|--|#|\s|$)/)?.[0];
  // Built by `&-item` in uswds-core's nav-list mixin, whose parent the SCSS scan can't know.
  const fromNavListMixin = ["usa-in-page-nav__list__item", "usa-sidenav__sublist-item"];

  it("records the compiled CSS provenance", () => {
    expect(classes.utilitySource).toMatchObject({
      package: "@uswds/uswds",
      version: ref.slice(1),
      integrity: expect.stringMatching(/^sha512-/),
    });
    expect(classes.utilities.length).toBeGreaterThan(1000);
  });

  it("finds every CSS-only usa-* class in a block whose SCSS selector was interpolated", () => {
    const interpolated = new Set(classes.unresolved.map((u) => blockOf(u.selector)));
    const cssOnly = classes.all.filter((c) => !has(c, "scss") && !has(c, "golden"));

    expect(cssOnly.length).toBeGreaterThan(0);
    const unexplained = cssOnly.filter(
      (c) => !interpolated.has(c.split(/__|--/)[0]) && !fromNavListMixin.includes(c),
    );
    expect(unexplained).toEqual([]);
  });

  it("lists every vocabulary class missing from the compiled CSS, for review", () => {
    // JS hooks, demo-page classes, and template classes styled only through [class*=] or parent
    // selectors. Reviewed for v3.14.0; a change here means the SCSS scan or a template changed.
    expect(classes.all.filter((c) => !has(c, "css"))).toEqual([
      "usa-accordion--multiselectable",
      "usa-alert--no-heading",
      "usa-character-count",
      "usa-character-count__field",
      "usa-character-count__message",
      "usa-color-text-visited",
      "usa-date-picker",
      "usa-date-range-picker",
      "usa-form-group--select",
      "usa-heading-alt",
      "usa-line-length-example",
      "usa-nav-link",
      "usa-pagination__link-text",
      "usa-pagination__page-no",
      "usa-site-alert--no-heading",
      "usa-step-indicator__heading-counter",
      "usa-step-indicator__heading-text",
      "usa-summary-box__body",
      "usa-table__announcement-region",
    ]);
  });
});

const hasClone = existsSync(path.join(USWDS_SOURCE_ROOT, ".git")) && existsSync(LIFECYCLE_FILE);

describe.skipIf(!hasClone)(
  `drift (skipped without a uswds clone at USWDS_SOURCE_ROOT and uswds-site; the weekly job in #62 covers CI)`,
  () => {
    it("regenerates the newest committed ref byte for byte", async () => {
      const ref = availableRefs().at(-1)!;
      const out = await fs.mkdtemp(path.join(tmpdir(), "drift-"));
      try {
        await generateReference(ref, out);
        const generated = await listFiles(path.join(out, ref));

        expect(generated.length).toBeGreaterThan(0);
        for (const rel of generated) {
          const [fresh, committed] = await Promise.all([
            fs.readFile(path.join(out, ref, rel), "utf8"),
            fs.readFile(path.join(DATA_DIR, ref, rel), "utf8"),
          ]);
          expect(fresh, rel).toBe(committed);
        }
      } finally {
        await fs.rm(out, { recursive: true, force: true });
      }
    }, 30_000);
  },
);

async function listFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)))
    .sort();
}
