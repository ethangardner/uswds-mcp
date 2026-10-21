import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as anatomy from "../src/validator/anatomy.js";
import { exportAnatomy } from "./export-anatomy.js";

describe("exportAnatomy", () => {
  const outRoot = fs.mkdtempSync(path.join(os.tmpdir(), "anatomy-export-"));
  const refDir = () => path.join(outRoot, anatomy.anatomyIndex().uswdsVersion);

  afterEach(() => vi.restoreAllMocks());

  it("keeps the previous export when a bundle fails mid-run", () => {
    exportAnatomy(undefined, outRoot);
    const before = fs.readdirSync(refDir()).sort();
    const real = anatomy.getAnatomy;
    let calls = 0;
    vi.spyOn(anatomy, "getAnatomy").mockImplementation((...args) => {
      if (++calls === 3) throw new Error("boom");
      return real(...args);
    });

    expect(() => exportAnatomy(undefined, outRoot)).toThrow("boom");
    expect(fs.readdirSync(refDir()).sort()).toEqual(before);
    expect(fs.readdirSync(outRoot)).toEqual([anatomy.anatomyIndex().uswdsVersion]);
  });
});
