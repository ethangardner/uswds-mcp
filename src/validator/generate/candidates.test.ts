import { describe, it, expect } from "vitest";
import { candidateSpec, diffSpec } from "./candidates.js";
import { ComponentSpecSchema, type ComponentSpec } from "../specs/schema.js";

const widget = (attrs: string) =>
  `<div class="usa-widget"><h2 class="usa-widget__heading"><button class="usa-widget__button" ${attrs} aria-controls="p">T</button></h2><div class="usa-widget__panel" id="p">x</div></div>`;

const renders = (third: string) => [
  {
    id: "usa-widget/a",
    template: "packages/usa-widget/src/usa-widget.twig",
    html: widget('type="button" data-x="1" aria-expanded="false"'),
  },
  {
    id: "usa-widget/b",
    template: "packages/usa-widget/src/usa-widget.twig",
    html: widget('type="button" data-x="1" aria-expanded="true"'),
  },
  { id: "usa-widget/c", template: "packages/usa-widget/src/usa-widget.twig", html: widget(third) },
];

const candidate = (third = 'type="button" data-x="2" aria-expanded="false"') =>
  candidateSpec("usa-widget", renders(third));

describe("candidateSpec", () => {
  it("keeps only facts that hold in every render", async () => {
    const { button } = (await candidate()).parts;

    expect(button.attributes).toEqual({
      type: { required: true, values: ["button"] },
      "data-x": { required: true },
    });
    expect(button.aria).toMatchObject({
      "aria-expanded": { required: true, values: ["false", "true"] },
    });
  });

  it("drops an attribute missing from one render", async () => {
    expect((await candidate('aria-expanded="false"')).parts.button.attributes).toBeUndefined();
  });

  it("derives element, parent, id, and id references", async () => {
    const { root, heading, button, panel } = (await candidate()).parts;

    expect(root).toMatchObject({ class: "usa-widget", element: ["div"] });
    expect(heading).toMatchObject({ element: ["h2"], parent: { part: "root", direct: true } });
    expect(button.aria?.["aria-controls"]).toEqual({ required: true, idref: "panel" });
    expect(panel).toMatchObject({ id: "required", parent: { part: "root", direct: true } });
  });

  it("is a schema-valid spec marked generated", async () => {
    const spec = await candidate();

    expect(spec.generated).toBe(true);
    expect(ComponentSpecSchema.safeParse(spec).success).toBe(true);
  });
});

describe("diffSpec", () => {
  it("accepts a descendant claim that holds further up the chain", async () => {
    const c = await candidate();
    const button = { ...c.parts.button, parent: { part: "root", direct: false } };
    const spec: ComponentSpec = { ...c, generated: undefined, parts: { ...c.parts, button } };

    expect(diffSpec(spec, c).contradictions).toEqual([]);
  });

  it("reports missing facts, contradictions, and unobservable claims", async () => {
    const spec: ComponentSpec = {
      component: "widget",
      package: "usa-widget",
      docs: "/components/widget/",
      sources: ["packages/usa-widget/src/usa-widget.twig"],
      parts: {
        root: { class: "usa-widget", element: ["div"] },
        button: { class: "usa-widget__button", element: ["a"] },
        ghost: { class: "usa-widget__ghost", element: ["span"] },
      },
    };

    expect(diffSpec(spec, await candidate())).toEqual({
      missing: expect.arrayContaining([
        "part heading (usa-widget__heading)",
        'button: attribute type="button" in every render',
      ]),
      contradictions: ["button: goldens use <button>, spec allows <a>"],
      unobservable: [
        "ghost (usa-widget__ghost): not a generated part (a modifier, another block's class, or not rendered); cite a docs source",
      ],
    });
  });
});
