import { describe, it, expect, beforeAll, afterAll, onTestFinished } from "vitest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { writeTree } from "../lib/test-support/file-tree.js";
import { NoGoldenMarkupError, goldenMarkup, resolveVariant } from "./markup.js";
import { USWDS_VERSION } from "../config.js";

describe("resolveVariant", () => {
  const variants = [
    "usa-t",
    "usa-t--scrollable",
    "usa-t--scrollable~striped",
    "usa-t--stacked~header",
    "usa-t~striped",
  ];

  it.each([
    ["an exact id", "usa-t--scrollable~striped", "usa-t--scrollable~striped"],
    ["a ~ suffix of the package, ahead of a nested variant's suffix", "striped", "usa-t~striped"],
    ["a -- suffix of the package", "scrollable", "usa-t--scrollable"],
    ["a suffix only a nested variant has", "header", "usa-t--stacked~header"],
  ])("resolves %s", (_label, requested, expected) => {
    expect(resolveVariant("usa-t", variants, requested)).toBe(expected);
  });

  it("returns undefined for a variant that doesn't exist", () => {
    expect(resolveVariant("usa-t", variants, "nope")).toBeUndefined();
  });

  it("refuses an ambiguous suffix and lists the candidates", () => {
    const ambiguous = ["usa-t", "usa-t--a~x", "usa-t--b~x"];

    expect(() => resolveVariant("usa-t", ambiguous, "x")).toThrow(
      /more than one.*usa-t--a~x.*usa-t--b~x/,
    );
  });
});

describe("goldenMarkup", () => {
  let root: string;

  beforeAll(async () => {
    root = await writeTree({
      "packages/usa-x/src/usa-x.twig": '<div class="usa-x {{ modifier }}">{{ text }}</div>',
      "packages/usa-x/src/content/usa-x.json": '{ "text": "base" }',
      "packages/usa-x/src/content/usa-x~big.json": '{ "modifier": "usa-x--big" }',
      "packages/usa-broken/src/usa-broken.twig": "{% if %}",
      "packages/templates/usa-page/usa-page.twig": "<body></body>",
      "packages/usa-icon/src/usa-icon.twig": "<p>gallery</p>",
      "packages/usa-icon/src/usa-icon--sizes/usa-icon--sizes.twig": "<p>sizes</p>",
    });
  });

  afterAll(() => rm(root, { recursive: true, force: true }));

  it("renders the base variant, with where it came from and the variants, base first", async () => {
    await expect(goldenMarkup(root).readGolden("usa-x")).resolves.toEqual({
      package: "usa-x",
      variant: "usa-x",
      variants: ["usa-x", "usa-x~big"],
      template: "packages/usa-x/src/usa-x.twig",
      ref: `v${USWDS_VERSION}`,
      markup: '<div class="usa-x ">base</div>\n',
    });
  });

  it("renders template markup when requesting the templates package", async () => {
    await expect(goldenMarkup(root).readGolden("templates")).resolves.toEqual({
      package: "templates",
      variant: "usa-page",
      variants: ["usa-page"],
      template: "packages/templates/usa-page/usa-page.twig",
      ref: `v${USWDS_VERSION}`,
      markup: "<body></body>\n",
    });
  });

  it.each(["usa-x~big", "big"])("renders the variant asked for as %s", async (variant) => {
    const golden = await goldenMarkup(root).readGolden("usa-x", { variant });

    expect(golden.markup).toBe('<div class="usa-x usa-x--big">base</div>\n');
  });

  it("plans and renders once, so later calls don't read the tree's files again", async () => {
    const own = await writeTree({
      "packages/usa-y/src/usa-y.twig": "<p>{{ text }}</p>",
      "packages/usa-y/src/content/usa-y~big.json": '{ "text": "big" }',
    });
    onTestFinished(() => rm(own, { recursive: true, force: true }));
    const golden = goldenMarkup(own);
    const first = await golden.readGolden("usa-y", { variant: "big" });
    await rm(path.join(own, "packages/usa-y/src/content"), { recursive: true });

    await expect(golden.readGolden("usa-y", { variant: "big" })).resolves.toEqual(first);
  });

  it("lists a package's variants, base first, without rendering any", async () => {
    await expect(goldenMarkup(root).variantsOf("usa-broken")).resolves.toEqual(["usa-broken"]);
  });

  it.each(["readGolden", "variantsOf"] as const)(
    "%s throws NoGoldenMarkupError for an unknown package",
    async (method) => {
      await expect(goldenMarkup(root)[method]("usa-nope")).rejects.toBeInstanceOf(
        NoGoldenMarkupError,
      );
    },
  );

  it("names the available variants when one doesn't exist", async () => {
    await expect(goldenMarkup(root).readGolden("usa-x", { variant: "nope" })).rejects.toThrow(
      /^"usa-x" has no variant "nope"\. Available: usa-x, usa-x~big\.$/,
    );
  });

  it("reports a render failure by template, without the source path", async () => {
    const error = await goldenMarkup(root)
      .readGolden("usa-broken")
      .catch((e: Error) => e);

    expect(String(error)).toMatch(/packages\/usa-broken\/src\/usa-broken\.twig .*failed to render/);
    expect(String(error)).not.toContain(root);
  });

  it("retries planning after a failure, so a source that appears later renders", async () => {
    const later = path.join(root, "..", `${path.basename(root)}-later`);
    onTestFinished(() => rm(later, { recursive: true, force: true }));
    const golden = goldenMarkup(later);
    await expect(golden.variantsOf("usa-z")).rejects.toThrow(/isn't available/);
    await writeTree({ "packages/usa-z/src/usa-z.twig": "<p></p>" }, later);

    await expect(golden.variantsOf("usa-z")).resolves.toEqual(["usa-z"]);
  });

  it("reports a missing USWDS source without its path", async () => {
    await expect(goldenMarkup(path.join(root, "nope")).readGolden("usa-x")).rejects.toThrow(
      /^The USWDS source isn't available, so no markup can be rendered\.$/,
    );
  });

  it("defaults usa-icon to its sizes variant instead of the full gallery, but still lists the gallery first", async () => {
    const golden = await goldenMarkup(root).readGolden("usa-icon");

    expect(golden.variant).toBe("usa-icon--sizes");
    expect(golden.markup).toBe("<p>sizes</p>\n");
    expect(golden.variants).toEqual(["usa-icon", "usa-icon--sizes"]);
  });

  it("still returns the gallery when it is asked for by id", async () => {
    const golden = await goldenMarkup(root).readGolden("usa-icon", { variant: "usa-icon" });

    expect(golden.variant).toBe("usa-icon");
    expect(golden.markup).toBe("<p>gallery</p>\n");
  });

  it("falls back to the base variant when a package's default override isn't in its renders", async () => {
    const bare = await writeTree({ "packages/usa-icon/src/usa-icon.twig": "<p>gallery</p>" });
    onTestFinished(() => rm(bare, { recursive: true, force: true }));

    const golden = await goldenMarkup(bare).readGolden("usa-icon");

    expect(golden.variant).toBe("usa-icon");
  });
});
