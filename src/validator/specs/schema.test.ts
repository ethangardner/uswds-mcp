import { describe, it, expect } from "vitest";
import { ComponentSpecSchema, parseSpec } from "./schema.js";
import { loadSpecFiles, loadSpecs } from "./index.js";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { SITE_ROOT, USWDS_SOURCE_ROOT } from "../../config.js";
import { loadReferenceData } from "../data.js";

const valid = () => ({
  component: "widget",
  package: "usa-widget",
  docs: "/components/widget/",
  sources: ["packages/usa-widget/src/usa-widget.twig"],
  parts: {
    root: { class: "usa-widget", element: ["div"], requiredChildren: ["button"] },
    button: {
      class: "usa-widget__button",
      element: ["button"],
      parent: { part: "root", direct: false },
      attributes: { type: { required: true, values: ["button"] } },
      aria: { "aria-controls": { required: true, idref: "panel" } },
    },
    panel: { class: "usa-widget__panel", element: ["div"], id: "required" },
  },
});

describe("ComponentSpecSchema", () => {
  it("accepts a valid spec", () => {
    expect(ComponentSpecSchema.safeParse(valid()).success).toBe(true);
  });

  it.each([
    {
      name: "an unknown parent part",
      mutate: (s: ReturnType<typeof valid>) => (s.parts.button.parent.part = "nope"),
      path: "parts.button.parent.part",
    },
    {
      name: "an unknown idref part",
      mutate: (s: ReturnType<typeof valid>) => (s.parts.button.aria["aria-controls"].idref = "x"),
      path: "parts.button.aria.aria-controls.idref",
    },
    {
      name: "an unknown required child",
      mutate: (s: ReturnType<typeof valid>) => (s.parts.root.requiredChildren = ["ghost"]),
      path: "parts.root.requiredChildren.0",
    },
    {
      name: "a bad element name",
      mutate: (s: ReturnType<typeof valid>) => (s.parts.root.element = ["Div!"]),
      path: "parts.root.element.0",
    },
    {
      name: "a landmark element the part does not allow",
      mutate: (s: ReturnType<typeof valid>) =>
        ((s.parts.root as Record<string, unknown>).landmark = {
          element: "nav",
          accessibleName: "required",
        }),
      path: "parts.root.landmark.element",
    },
    {
      name: "a missing class",
      mutate: (s: ReturnType<typeof valid>) => delete (s.parts.panel as { class?: string }).class,
      path: "parts.panel.class",
    },
  ])("rejects $name with path $path", ({ mutate, path }) => {
    const spec = valid();
    mutate(spec);

    expect(() => parseSpec(spec, "widget.json")).toThrow(`widget.json: ${path}:`);
  });
});

describe("loadSpecs", () => {
  it("loads and validates every committed spec", () => {
    const specs = loadSpecs();

    expect(specs.map((s) => s.component)).toContain("accordion");
  });
});

describe("loadSpecFiles", () => {
  it("pairs each spec with the file it was read from", () => {
    const files = loadSpecFiles();

    expect(files).toContainEqual({
      file: "accordion.json",
      spec: expect.objectContaining({ package: "usa-accordion" }),
    });
    expect(files.map((f) => f.spec)).toEqual(loadSpecs());
  });
});

const hasClones = existsSync(path.join(USWDS_SOURCE_ROOT, ".git")) && existsSync(SITE_ROOT);

describe.skipIf(!hasClones)("spec sources (skipped without uswds and uswds-site checkouts)", () => {
  const { ref } = loadReferenceData();
  const sources = loadSpecs().flatMap((s) =>
    s.sources.map((source) => ({ spec: s.component, source })),
  );

  it.each(sources)("$spec cites $source, which exists", ({ source }) => {
    if (source.startsWith("uswds-site/")) {
      expect(existsSync(path.join(SITE_ROOT, source.slice("uswds-site/".length)))).toBe(true);
    } else {
      const file = source.replace(/:\d+$/, "");
      expect(() =>
        execFileSync("git", ["-C", USWDS_SOURCE_ROOT, "cat-file", "-e", `${ref}:${file}`]),
      ).not.toThrow();
    }
  });
});
