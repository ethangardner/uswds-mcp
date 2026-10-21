import { describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { USWDS_SOURCE_ROOT } from "../config.js";
import { availableRefs, loadReferenceData, DATA_DIR } from "./data.js";
import { generateReference } from "./generate/index.js";
import type { GoldenIndex } from "./generate/render-golden.js";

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

const hasClone = existsSync(path.join(USWDS_SOURCE_ROOT, ".git"));

describe.skipIf(!hasClone)(
  `drift (skipped without a uswds clone at USWDS_SOURCE_ROOT; the weekly job in #62 covers CI)`,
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
