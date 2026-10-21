import { describe, it, expect } from "vitest";
import { specFor } from "./spec-cases.js";

describe("specFor", () => {
  it.each(["usa-header", "usa-nav", "usa-banner"])("resolves the package %s", (pkg) => {
    expect(specFor(pkg).package).toBe(pkg);
  });

  it.each(["header", "banner", "nope"])("does not resolve %s by component slug", (key) => {
    expect(() => specFor(key)).toThrow(`No spec for package "${key}"`);
  });
});
