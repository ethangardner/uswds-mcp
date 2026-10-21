import { describe, it, expect } from "vitest";
import { ComponentSpecSchema, parseSpec } from "./schema.js";
import { loadSpecs } from "./index.js";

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
