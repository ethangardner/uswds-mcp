import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";

/** Each loader, the directory it reads, and the kind its warning names. */
const LOADERS = [
  ["component", "_components", "loadComponents", "./components.js"],
  ["template", "_templates", "loadTemplates", "./templates.js"],
  ["pattern", "pages/patterns", "loadPatterns", "./patterns.js"],
  ["utility", "_utilities", "loadUtilities", "./utilities.js"],
  ["color guidance", "pages/design-tokens/color", "loadColorGuidance", "./color-guidance.js"],
] as const;

let siteRoot: string;
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ siteRoot, cleanup } = await pinnedSiteFixture());
  await writeTree(
    // Each file differs, since gray-matter caches what it parses by the file's text.
    Object.fromEntries(
      LOADERS.map(([kind, dir]) => [`${dir}/bad.md`, sitePage([`title: [unclosed ${kind}`])]),
    ),
    siteRoot,
  );
});

afterEach(() => vi.restoreAllMocks());
afterAll(async () => cleanup());

describe.each(LOADERS)("the %s loader", (kind, dir, loaderName, modulePath) => {
  it("names its kind and the file when it skips invalid front matter", async () => {
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const loaders: Record<string, () => Promise<unknown>> = await import(modulePath);

    await loaders[loaderName]();

    expect(stderr.mock.calls.map(([text]) => String(text)).join("")).toContain(
      `Warning: skipping ${kind} file with invalid front matter: ${path.join(siteRoot, dir, "bad.md")}`,
    );
  });
});
