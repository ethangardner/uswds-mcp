import { describe, it, expect } from "vitest";
import { goldenPackages, goldenVariants, readGolden } from "./golden-markup.js";

describe("goldenVariants", () => {
  it("lists a package's variants, base variant first", () => {
    expect(goldenVariants("usa-accordion")).toEqual([
      "usa-accordion",
      "usa-accordion~bordered",
      "usa-accordion~icon-end",
      "usa-accordion~icon-start",
      "usa-accordion~multiselectable",
    ]);
  });

  it.each(["usa-not-a-package", "templates"])("has no variants for %s", (pkg) => {
    expect(goldenVariants(pkg)).toEqual([]);
  });

  it("rejects a ref that isn't committed", () => {
    expect(() => goldenVariants("usa-accordion", "v0.0.0")).toThrow(/No USWDS reference data/);
  });
});

describe("readGolden", () => {
  it("returns the base variant's render, with where it came from", () => {
    const golden = readGolden("usa-accordion");

    expect(golden).toMatchObject({
      package: "usa-accordion",
      variant: "usa-accordion",
      template: "packages/usa-accordion/src/usa-accordion.twig",
      ref: expect.stringMatching(/^v\d/),
    });
    expect(golden.markup).toContain('class="usa-accordion');
  });

  it.each(["usa-accordion~bordered", "bordered"])("finds a variant by %s", (variant) => {
    const golden = readGolden("usa-accordion", variant);

    expect(golden.variant).toBe("usa-accordion~bordered");
    expect(golden.markup).toContain("usa-accordion--bordered");
  });

  it("names the available variants when one doesn't exist", () => {
    expect(() => readGolden("usa-accordion", "nope")).toThrow(/usa-accordion~bordered/);
  });

  it("reads a render for every package it lists", () => {
    for (const pkg of goldenPackages()) {
      expect(readGolden(pkg).markup.length, pkg).toBeGreaterThan(0);
    }
  });
});

describe("goldenPackages", () => {
  it("lists component packages only, not the page templates", () => {
    expect(goldenPackages()).toContain("usa-accordion");
    expect(goldenPackages()).not.toContain("templates");
  });
});
