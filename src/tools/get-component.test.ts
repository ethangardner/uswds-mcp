import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { getComponentTool as GetComponentTool } from "./get-component.js";

let sourceRoot: string;
let getComponentTool: typeof GetComponentTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ getComponentTool } = await import("./get-component.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("getComponentTool", () => {
  it("returns full docs merged with _meta including the resolved source ref", async () => {
    const result = await getComponentTool.handler({ slug: "button" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.title).toBe("Button");
    expect(payload._meta.resolvedRef).toBe("v1.0.0");
    expect(payload._meta.uswdsVersion).toBe("3.9.0");
    expect(payload._meta.cdnBase).toContain("3.9.0");
  });

  it("does not add a JS-required banner when jsInitialization.requiresJs is absent", async () => {
    const result = await getComponentTool.handler({ slug: "button" }, makeFixtureStore());
    expect(result.content).toHaveLength(1);
  });

  it("prepends a JAVASCRIPT REQUIRED banner as a separate content block when requiresJs is true", async () => {
    const result = await getComponentTool.handler({ slug: "accordion" }, makeFixtureStore());

    expect(result.content).toHaveLength(2);
    expect(result.content[0].text).toContain("JAVASCRIPT REQUIRED");
    const payload = JSON.parse(result.content[1].text);
    expect(payload.slug).toBe("accordion");
  });

  it("returns a not-found error listing available slugs", async () => {
    const result = await getComponentTool.handler({ slug: "nope" }, makeFixtureStore());

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("accordion");
    expect(result.content[0].text).toContain("button");
  });

  it("rejects a missing slug", async () => {
    await expect(getComponentTool.handler({}, makeFixtureStore())).rejects.toThrow();
  });

  it("documents relatedTemplates in its tool description", () => {
    expect(getComponentTool.description).toContain("relatedTemplates");
  });

  it("attaches relatedTemplates when the component composes multi-field forms", async () => {
    const store = makeFixtureStore();
    store.components.set("form", {
      slug: "form",
      title: "Form",
      lead: "Forms allow users to enter data.",
      permalink: "/components/form/",
      package: "usa-form",
      status: "recommended",
      variants: [],
      settings: [],
      guidance: {},
    });
    const result = await getComponentTool.handler({ slug: "form" }, store);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.relatedTemplates).toBeDefined();
    expect(payload.relatedTemplates[0].template).toBe("name-form");
  });
});
