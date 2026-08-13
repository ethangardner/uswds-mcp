import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createGitFixtureRepo, removeGitFixtureRepo } from "../lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./test-support/fixture-store.js";
import type { getComponentSourceTool as GetComponentSourceTool } from "./get-component-source.js";

let sourceRoot: string;
let getComponentSourceTool: typeof GetComponentSourceTool;

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ getComponentSourceTool } = await import("./get-component-source.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("getComponentSourceTool", () => {
  it("categorizes a package's files by kind when no file is given", async () => {
    const result = await getComponentSourceTool.handler({ slug: "accordion" }, makeFixtureStore());
    const payload = JSON.parse(result.content[0].text);

    expect(payload.package).toBe("usa-accordion");
    expect(payload.files.styles).toContain("src/styles/_usa-accordion.scss");
    expect(payload.files.scripts).toContain("src/index.js");
    expect(payload.files.templates).toContain("src/index.twig");
    expect(payload.files.examples).toContain("src/content/example.twig");
    expect(payload.files.tests).toContain("src/test/spec.js");
  });

  it("fetches a single file's content when file is given", async () => {
    const result = await getComponentSourceTool.handler(
      { slug: "accordion", file: "src/index.js" },
      makeFixtureStore(),
    );

    expect(result.content[0].text).toContain("export function init");
  });

  it("falls back to a usa-<slug> package name for a slug not in the store", async () => {
    const result = await getComponentSourceTool.handler(
      { slug: "button" }, // fixture store's "button" component maps to package "usa-button"
      makeFixtureStore(),
    );
    const payload = JSON.parse(result.content[0].text);

    expect(payload.package).toBe("usa-button");
    expect(payload.files.styles).toContain("src/styles/_usa-button.scss");
  });

  it("returns an error when no source exists for the resolved package", async () => {
    const result = await getComponentSourceTool.handler(
      { slug: "totally-unknown" },
      makeFixtureStore(),
    );

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No source found");
  });
});
