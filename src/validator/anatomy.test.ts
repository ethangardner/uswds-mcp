import fs from "node:fs";
import { describe, it, expect, vi, afterEach } from "vitest";
import { AnatomyBundleSchema, anatomyIndex, getAnatomy } from "./anatomy.js";
import { availableRefs } from "./data.js";

describe("anatomy export", () => {
  const index = anatomyIndex();

  it("lists every package with golden renders or a spec, spec null when there's none", () => {
    expect(index.uswdsVersion).toBe(availableRefs().at(-1));
    expect(index.components).toContainEqual(
      expect.objectContaining({
        package: "usa-accordion",
        component: "accordion",
        spec: "accordion.json",
      }),
    );
    expect(index.components.some((c) => c.spec === null)).toBe(true);
  });

  it.each(anatomyIndex().components.map((c) => c.package))(
    "%s bundle validates against the schema",
    (pkg) => {
      expect(() => AnatomyBundleSchema.parse(getAnatomy(pkg))).not.toThrow();
    },
  );

  it("includes the accordion's 5 variants, its spec, and no JS-generated classes", () => {
    const bundle = getAnatomy("accordion");

    expect(bundle.variants.map((v) => v.variant)).toEqual([
      "usa-accordion",
      "usa-accordion~bordered",
      "usa-accordion~icon-end",
      "usa-accordion~icon-start",
      "usa-accordion~multiselectable",
    ]);
    expect(bundle.variants[0].html).toContain('class="usa-accordion__button"');
    expect(bundle.spec?.parts.button.class).toBe("usa-accordion__button");
    expect(bundle.classes.elements).toContain("heading");
    expect(bundle.jsGenerated).toEqual([]);
    expect(bundle.sources).toContain("packages/usa-accordion/src/usa-accordion.twig");
  });

  it("lists the classes a JS-enhanced component's script generates", () => {
    expect(getAnatomy("usa-combo-box").jsGenerated).toContain("usa-combo-box__list");
  });

  it("is deterministic", () => {
    expect(JSON.stringify(getAnatomy("usa-banner"))).toBe(JSON.stringify(getAnatomy("usa-banner")));
  });

  it("supports older refs, and rejects unknown packages", () => {
    expect(getAnatomy("usa-accordion", "v3.13.0").uswdsVersion).toBe("v3.13.0");
    expect(() => getAnatomy("usa-nope")).toThrow(/usa-nope/);
  });
});

describe("without golden renders (the built package)", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["getAnatomy", () => getAnatomy("usa-accordion")],
    ["anatomyIndex", () => anatomyIndex()],
  ])("%s names the missing data instead of a raw ENOENT", (_name, call) => {
    const real = fs.readFileSync;
    vi.spyOn(fs, "readFileSync").mockImplementation(((
      file: fs.PathOrFileDescriptor,
      ...rest: unknown[]
    ) => {
      if (!String(file).endsWith("golden/index.json"))
        return (real as (...a: unknown[]) => unknown)(file, ...rest);
      throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
    }) as typeof fs.readFileSync);

    expect(call).toThrow(/Golden renders.*source checkout/s);
  });
});
