import { describe, it, expect } from "vitest";
import { findComponent } from "./component-lookup.js";
import { buildComponent } from "../tools/test-support/fixture-store.js";

const components = new Map(
  [
    buildComponent("accordion", { package: "usa-accordion" }),
    buildComponent("side-navigation", { package: "usa-sidenav" }),
    buildComponent("data-visualizations", { package: "" }),
  ].map((c) => [c.slug, c]),
);

describe("findComponent", () => {
  it.each([
    ["the slug", "accordion", "accordion"],
    ["any case", "Accordion", "accordion"],
    ["any case", "ACCORDION", "accordion"],
    ["the package name", "usa-accordion", "accordion"],
    ["the package name without usa-", "sidenav", "side-navigation"],
    ["a package-less component by its own slug", "data-visualizations", "data-visualizations"],
  ])("finds a component by %s (%s)", (_label, name, slug) => {
    expect(findComponent(components, name)?.slug).toBe(slug);
  });

  it("finds nothing for a misspelling", () => {
    expect(findComponent(components, "accordian")).toBeUndefined();
  });
});
