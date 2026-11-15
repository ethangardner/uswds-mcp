import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { rm } from "node:fs/promises";
import { writeTree } from "../lib/test-support/file-tree.js";
import { NoGoldenMarkupError, goldenMarkup, resolveVariant } from "./markup.js";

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
  const COMMIT = "a".repeat(40);
  /** A source whose commit and ref can be swapped per test; `tree` always serves the fixture. */
  const source = (commit = COMMIT) => ({
    commit: vi.fn(async () => commit),
    ref: vi.fn(async () => "v9.9.9"),
    tree: vi.fn(async () => root),
  });

  beforeAll(async () => {
    root = await writeTree({
      "packages/usa-x/src/usa-x.twig": '<div class="usa-x {{ modifier }}">{{ text }}</div>',
      "packages/usa-x/src/content/usa-x.json": '{ "text": "base" }',
      "packages/usa-x/src/content/usa-x~big.json": '{ "modifier": "usa-x--big" }',
      "packages/usa-broken/src/usa-broken.twig": "{% if %}",
      "packages/templates/usa-page/usa-page.twig": "<body></body>",
    });
  });

  afterAll(() => rm(root, { recursive: true, force: true }));

  it("renders the base variant, with where it came from and the variants, base first", async () => {
    await expect(goldenMarkup(source()).readGolden("usa-x")).resolves.toEqual({
      package: "usa-x",
      variant: "usa-x",
      variants: ["usa-x", "usa-x~big"],
      template: "packages/usa-x/src/usa-x.twig",
      ref: "v9.9.9",
      markup: '<div class="usa-x ">base</div>\n',
    });
  });

  it("renders template markup when requesting the templates package", async () => {
    await expect(goldenMarkup(source()).readGolden("templates")).resolves.toEqual({
      package: "templates",
      variant: "usa-page",
      variants: ["usa-page"],
      template: "packages/templates/usa-page/usa-page.twig",
      ref: "v9.9.9",
      markup: "<body></body>\n",
    });
  });

  it.each(["usa-x~big", "big"])("renders the variant asked for as %s", async (variant) => {
    const golden = await goldenMarkup(source()).readGolden("usa-x", { variant });

    expect(golden.markup).toBe('<div class="usa-x usa-x--big">base</div>\n');
  });

  it("plans and renders once per commit, and again when the commit changes", async () => {
    const first = source();
    const golden = goldenMarkup(first);
    await golden.readGolden("usa-x");
    await golden.readGolden("usa-x", { variant: "big" });
    first.commit.mockResolvedValue("b".repeat(40));
    await golden.readGolden("usa-x");

    expect(first.tree.mock.calls).toEqual([[COMMIT], ["b".repeat(40)]]);
  });

  it("lists a package's variants, base first, without rendering any", async () => {
    await expect(goldenMarkup(source()).variantsOf("usa-broken")).resolves.toEqual(["usa-broken"]);
  });

  it.each(["readGolden", "variantsOf"] as const)(
    "%s throws NoGoldenMarkupError for an unknown package",
    async (method) => {
      await expect(goldenMarkup(source())[method]("usa-nope")).rejects.toBeInstanceOf(
        NoGoldenMarkupError,
      );
    },
  );

  it("names the available variants when one doesn't exist", async () => {
    await expect(goldenMarkup(source()).readGolden("usa-x", { variant: "nope" })).rejects.toThrow(
      /^"usa-x" has no variant "nope"\. Available: usa-x, usa-x~big\.$/,
    );
  });

  it("reports a render failure by template, without the extracted tree's path", async () => {
    const error = await goldenMarkup(source())
      .readGolden("usa-broken")
      .catch((e: Error) => e);

    expect(String(error)).toMatch(/packages\/usa-broken\/src\/usa-broken\.twig .*failed to render/);
    expect(String(error)).not.toContain(root);
  });

  it("reports a missing USWDS source without its path", async () => {
    const missing = {
      ...source(),
      commit: vi.fn(async () => Promise.reject(new Error("/srv/uswds: not a git repo"))),
    };

    await expect(goldenMarkup(missing).readGolden("usa-x")).rejects.toThrow(
      /^The USWDS source isn't available, so no markup can be rendered\.$/,
    );
  });
});
