import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "node:path";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import { writeTree } from "../lib/test-support/file-tree.js";

const SPACING = "positive:\n  small:\n    - token: '205'\n      value: 20px\n";
const SIZE = "system:\n  - token: micro\n    value: 10px\n";

let cleanup: () => Promise<void>;
let loadTokens: () => Promise<Map<string, string>>;

beforeAll(async () => {
  let siteRoot: string;
  ({ siteRoot, cleanup } = await pinnedSiteFixture());
  await writeTree(
    {
      "spacing.yml": SPACING,
      "typesetting/size.yml": SIZE,
      "meta.yml": "general:\n  - spacing\n",
      "typesetting/meta.yml": "- size\n",
    },
    path.join(siteRoot, "_data/tokens"),
  );
  ({ loadTokens } = await import("./tokens.js"));
});

afterAll(async () => {
  await cleanup();
});

describe("loadTokens", () => {
  it("keys each token file by its path without .yml, with its text unchanged", async () => {
    expect(await loadTokens()).toEqual(
      new Map([
        ["spacing", SPACING],
        ["typesetting/size", SIZE],
      ]),
    );
  });
});
