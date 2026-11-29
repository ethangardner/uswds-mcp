import { describe, it, expect } from "vitest";
import { buildComponent, makeFixtureStore } from "./test-support/fixture-store.js";
import { getComponentTool } from "./get-component.js";

describe("getComponentTool", () => {
  it("returns full docs merged with _meta including the resolved source ref", async () => {
    const result = await getComponentTool.run({ slug: "button" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.title).toBe("Button");
    expect(payload._meta.resolvedRef).toBe("v3.9.0");
    expect(payload._meta.uswdsVersion).toBe("3.9.0");
    expect(payload._meta.cdnBase).toContain("3.9.0");
  });

  it("does not add a JS-required banner when jsInitialization.requiresJs is absent", async () => {
    const result = await getComponentTool.run({ slug: "button" }, makeFixtureStore());
    expect(result.content).toHaveLength(1);
  });

  it("prepends a JAVASCRIPT REQUIRED banner as a separate content block when requiresJs is true", async () => {
    const result = await getComponentTool.run({ slug: "accordion" }, makeFixtureStore());

    expect(result.content).toHaveLength(2);
    expect(result.content[0].text).toContain("JAVASCRIPT REQUIRED");
    const payload = JSON.parse(result.content[1].text);
    expect(payload.slug).toBe("accordion");
  });

  it("returns a not-found error listing available slugs", async () => {
    const result = await getComponentTool.run({ slug: "nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("accordion");
    expect(result.content[0].text).toContain("button");
  });

  it("documents relatedTemplates in its tool description", () => {
    expect(getComponentTool.description).toContain("relatedTemplates");
  });

  it("attaches relatedTemplates when the component composes multi-field forms", async () => {
    const store = makeFixtureStore();
    store.components.set("form", buildComponent("form", { title: "Form" }));
    const result = await getComponentTool.run({ slug: "form" }, store);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.relatedTemplates).toBeDefined();
    expect(payload.relatedTemplates[0].template).toBe("name-form");
  });

  it.each([
    ["a case-insensitive slug", "ACCORDION", "accordion"],
    ["a package name", "usa-button", "button"],
  ])("resolves %s (%s) to the component", async (_label, slug, expected) => {
    const result = await getComponentTool.run({ slug }, makeFixtureStore());
    const payload = JSON.parse(result.content.at(-1)!.text);
    expect(payload.slug).toBe(expected);
  });

  it("resolves relatedTemplates when the component is looked up by an alias", async () => {
    const store = makeFixtureStore();
    store.components.set("form", buildComponent("form", { title: "Form" }));
    const result = await getComponentTool.run({ slug: "usa-form" }, store);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.relatedTemplates[0].template).toBe("name-form");
  });
});
