import { describe, it, expect } from "vitest";
import path from "node:path";
import { SITE_PIN, pinnedTreeDir } from "./config.js";

describe("pinnedTreeDir", () => {
  const dir = (paths: string[]) => pinnedTreeDir({ ...SITE_PIN, paths }, "/cache");

  it("names the folder by repo and commit", () => {
    expect(path.dirname(dir(SITE_PIN.paths))).toBe("/cache/uswds-mcp");
    expect(path.basename(dir(SITE_PIN.paths))).toMatch(
      new RegExp(`^uswds-site-${SITE_PIN.commit}-[0-9a-f]{8}$`),
    );
  });

  it("gives a new folder when the fetched paths change, so a cache never lacks a pinned path", () => {
    expect(dir([...SITE_PIN.paths, "_layouts"])).not.toBe(dir(SITE_PIN.paths));
  });
});
