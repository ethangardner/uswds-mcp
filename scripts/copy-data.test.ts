import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyReferenceData, copySpecs } from "./copy-data.js";

describe("copySpecs", () => {
  let dir: string;
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "copy-specs-"));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("copies spec JSON, drops specs whose source is gone, and keeps the compiled loaders", () => {
    const [from, to] = [path.join(dir, "src"), path.join(dir, "dist")];
    write(path.join(from, "a.json"), '{"a":1}');
    write(path.join(from, "README.md"), "not a spec");
    // tsc emits the loaders into the same directory the specs are copied to.
    write(path.join(to, "index.js"), "export {};");
    write(path.join(to, "stale.json"), '{"gone":true}');

    copySpecs(from, to);

    expect(fs.readdirSync(to).sort()).toEqual(["a.json", "index.js"]);
    expect(fs.readFileSync(path.join(to, "index.js"), "utf8")).toBe("export {};");
  });
});

describe("copyReferenceData", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "copy-ref-"));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("ships runtime data and component golden renders, and leaves out test-only files", () => {
    const [from, to] = [path.join(dir, "src"), path.join(dir, "dist")];
    const files = {
      "v1/classes.json": "{}",
      "v1/meta.json": "{}",
      "v1/golden/index.json": "{}",
      "v1/golden/usa-alert/usa-alert.html": "<div></div>",
      "v1/golden/templates/usa-landing.html": "<html></html>",
      "v1/golden-policy.json": "{}",
      "v1/candidates/usa-alert.json": "{}",
      "README.md": "docs",
    };
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(from, file)), { recursive: true });
      fs.writeFileSync(path.join(from, file), text);
    }
    fs.mkdirSync(to);
    fs.writeFileSync(path.join(to, "stale.json"), "{}");

    copyReferenceData(from, to);

    expect(
      fs
        .readdirSync(to, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => path.relative(to, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
        .sort(),
    ).toEqual([
      "v1/classes.json",
      "v1/golden/index.json",
      "v1/golden/usa-alert/usa-alert.html",
      "v1/meta.json",
    ]);
  });
});
