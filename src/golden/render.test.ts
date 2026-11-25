import { describe, it, expect, beforeAll, afterAll, onTestFinished } from "vitest";
import { rm } from "node:fs/promises";
import { writeTree } from "../lib/test-support/file-tree.js";
import { BUTTON_STATE_DEMO } from "./test-support/button-state.js";
import { planRenders, renderCase, type DataMapping, type RenderPlan } from "./render.js";

const SSN = "packages/usa-mask/src/content/usa-mask-ssn.json";
const IGNORED = "packages/usa-mask/src/content/usa-mask-ignored.json";
// Named like a variant of usa-mask.twig, so only the map keeps it from rendering.
const IGNORED_BY_NAME = "packages/usa-mask/src/content/usa-mask~draft.json";

const FIXTURE = {
  "packages/usa-card/src/usa-card.twig":
    '<div class="usa-card {{ modifier }}">   \n\n\n\n  <h2>{{ heading.text }} {{ heading.level }}</h2>\n' +
    '  {% include "@components/usa-tag/src/usa-tag.twig" %}\n' +
    '  {% for l in links %}<a href="{{ l.href }}">{{ l.text }}</a>{% endfor %}\n</div>\n',
  "packages/usa-card/src/content/usa-card.json":
    '{ "heading": { "text": "Card", "level": 2 }, "links": [{ "text": "A", "href": "/a" }, { "text": "Z", "href": "/z" }] }',
  "packages/usa-card/src/content/usa-card~flag.json":
    '{ "modifier": "usa-card--flag", "heading": { "text": "Flag" }, "links": [{ "text": "B", "href": "/b" }] }',
  "packages/usa-card/src/usa-card--sub/usa-card--sub.twig":
    "<ul>{% for i in items %}<li>{{ i }}</li>{% endfor %}<li>{{ modifier }}</li></ul>",
  "packages/usa-card/src/usa-card--sub/usa-card--sub.json": '{ "items": ["a", "b"] }',
  "packages/usa-card/src/usa-card--sub/usa-card--sub~v.json": '{ "modifier": "v" }',
  "packages/usa-tag/src/usa-tag.twig": '<span class="usa-tag">tag</span>',
  "packages/usa-tag/src/_usa-tag-partial.twig": "partial",
  "packages/usa-tag/src/_includes/usa-tag-inner.twig": "inner",
  "packages/usa-tag/src/test/usa-tag-test.twig": "test",
  "packages/_usa-shared/src/usa-shared.twig": "shared",
  "packages/_usa-shared/src/usa-shared.json": "{}",
  "packages/usa-case/src/b.twig": "lower",
  "packages/usa-case/src/B-x.twig": "upper",
  "packages/usa-broken/src/usa-broken.twig": "{% if %}",
  "packages/templates/usa-page/usa-page.twig": "<body>{{ title }}</body>",
  "packages/templates/usa-page/usa-page.json": '{ "title": "Page" }',
  "packages/usa-mask/src/usa-mask.twig": '<input value="{{ mask }}">',
  [SSN]: '{ "mask": "ssn" }',
  [IGNORED]: '{ "mask": "ignored" }',
  [IGNORED_BY_NAME]: '{ "mask": "draft" }',
  "packages/usa-button/src/usa-button.twig":
    '<button class="usa-button  ">Default</button>\n\n' +
    '<button class="usa-button  usa-button--hover">Hover</button>\n\n' +
    '<button class="usa-button  usa-button--active">Active</button>\n\n' +
    '<button class="usa-button  usa-focus">Focus</button>\n' +
    '<a class="usa-link usa-focus">Focused link</a>\n' +
    '<button class="usa-button usa-button--secondary">Secondary</button>\n' +
    '<div>\n  <button class="usa-button usa-button--hover">Hover</button>\n  <span>kept</span>\n</div>\n',
};

const mapped: Record<string, DataMapping> = {
  [SSN]: { template: "packages/usa-mask/src/usa-mask.twig" },
  [IGNORED]: { ignore: "Not rendered" },
  [IGNORED_BY_NAME]: { ignore: "Not rendered" },
};

let root: string;
let plan: RenderPlan;

const caseOf = (id: string) => plan.cases.find((c) => c.id === id);
const ids = () => plan.cases.map((c) => c.id);
const html = async (id: string) => {
  const found = caseOf(id);
  if (!found) throw new Error(`no case ${id}`);
  return renderCase(root, found);
};

beforeAll(async () => {
  root = await writeTree(FIXTURE);
  plan = await planRenders(root, mapped);
});

afterAll(() => rm(root, { recursive: true, force: true }));

describe("planRenders", () => {
  it("plans the base data and each variant, with where each came from", () => {
    expect(caseOf("usa-card/usa-card~flag")).toMatchObject({
      package: "usa-card",
      variant: "usa-card~flag",
      template: "packages/usa-card/src/usa-card.twig",
      contentFile: "packages/usa-card/src/content/usa-card~flag.json",
      baseFile: "packages/usa-card/src/content/usa-card.json",
    });
  });

  it("plans a template without data once, and skips partials, tests and _ packages", () => {
    expect(ids().filter((id) => /^(usa-tag|_usa-shared)\//.test(id))).toEqual(["usa-tag/usa-tag"]);
    expect(caseOf("usa-tag/usa-tag")?.contentFile).toBeNull();
  });

  it("pairs explicitly mapped data files, without a base merge", () => {
    expect(caseOf("usa-mask/usa-mask-ssn")).toMatchObject({ contentFile: SSN, baseFile: null });
  });

  it.each([
    ["outside the naming convention", IGNORED],
    ["even when their name pairs them with a template", IGNORED_BY_NAME],
  ])("skips data files the map ignores, %s", (_label, file) => {
    expect(plan.cases.map((c) => c.contentFile)).not.toContain(file);
  });

  it("sorts cases by code unit, independent of locale", () => {
    expect(ids()).toEqual([...ids()].sort());
  });

  it("reports nothing for a tree the data map covers", () => {
    expect(plan.problems).toEqual([]);
  });

  // A new USWDS release must not break the tool, so these are reported instead of thrown; the
  // real-source test turns them into failures when a USWDS clone is available.
  it.each([
    ["a data file is neither paired nor mapped", {}, /usa-mask-ssn\.json.*neither paired/],
    [
      "a map entry names a template that doesn't exist",
      { ...mapped, [SSN]: { template: "packages/usa-mask/src/missing.twig" } },
      /missing\.twig/,
    ],
    [
      "a map key is not a data file",
      { ...mapped, "packages/usa-mask/src/content/gone.json": { ignore: "x" } },
      /gone\.json/,
    ],
  ])(
    "reports, rather than throws, when %s",
    async (_label, dataMap: Record<string, DataMapping>, problem) => {
      const { problems } = await planRenders(root, dataMap);

      expect(problems.join("\n")).toMatch(problem);
    },
  );

  it("leaves out, and reports, an id two templates would claim", async () => {
    // `usa-x--tile.json` is the base of `usa-x--tile.twig` and a `--` variant of `usa-x.twig`.
    const clash = await writeTree({
      "packages/usa-x/src/usa-x.twig": "x",
      "packages/usa-x/src/usa-x--tile.twig": "tile",
      "packages/usa-x/src/content/usa-x--tile.json": "{}",
    });
    onTestFinished(() => rm(clash, { recursive: true, force: true }));

    const { cases, problems } = await planRenders(clash, {});

    expect(cases).toEqual([]);
    expect(problems.join("\n")).toMatch(/usa-x\/usa-x--tile.*more than one template/);
  });
});

describe("renderCase", () => {
  it("deep-merges a variant's objects over its base data", async () => {
    expect(await html("usa-card/usa-card")).toContain("<h2>Card 2</h2>");
    expect(await html("usa-card/usa-card~flag")).toContain('<div class="usa-card usa-card--flag">');
    // The variant overrides heading.text but inherits heading.level from the base.
    expect(await html("usa-card/usa-card~flag")).toContain("<h2>Flag 2</h2>");
  });

  it("takes a variant's arrays whole, as USWDS's Storybook stories pass them", async () => {
    const flag = await html("usa-card/usa-card~flag");

    expect(flag).toContain('<a href="/b">B</a>');
    expect(flag).not.toContain("/z");
  });

  it("merges a variant of a template whose own name contains -- over that template's base", async () => {
    expect(await html("usa-card/usa-card--sub~v")).toBe(
      "<ul><li>a</li><li>b</li><li>v</li></ul>\n",
    );
  });

  it("resolves @components includes", async () => {
    expect(await html("usa-card/usa-card")).toContain('<span class="usa-tag">tag</span>');
  });

  it("renders mapped data on its own", async () => {
    expect(await html("usa-mask/usa-mask-ssn")).toContain('value="ssn"');
  });

  it("normalizes only trailing whitespace, blank-line runs, and the render's outer blank lines", async () => {
    expect(await html("usa-card/usa-card")).toMatch(/^<div class="usa-card ">\n\n {2}<h2>/);
  });

  it("throws on a template that fails to render", async () => {
    await expect(html("usa-broken/usa-broken")).rejects.toThrow();
  });

  it("drops Storybook-only state elements (hover, active, focus) but keeps the rest", async () => {
    const markup = await html("usa-button/usa-button");

    expect(markup).not.toMatch(BUTTON_STATE_DEMO);
    expect(markup).toContain(">Default</button>");
    expect(markup).not.toContain(">Focus</button>");
    expect(markup).toContain('<a class="usa-link usa-focus">Focused link</a>');
    expect(markup).toContain('<button class="usa-button usa-button--secondary">Secondary</button>');
  });

  it("leaves no indentation behind where it strips an element", async () => {
    const markup = await html("usa-button/usa-button");

    expect(markup).toContain("<div>\n  <span>kept</span>\n</div>");
  });
});
