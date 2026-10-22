import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copySpecs } from "./copy-data.js";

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
