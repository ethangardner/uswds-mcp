import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderGolden, writeGolden, type GoldenResult } from "./render-golden.js";

let root: string;

async function put(rel: string, content: string) {
  await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await writeFile(path.join(root, rel), content);
}

const render = (dataMap = {}) => renderGolden({ root, ref: "v0.0.1", commit: "abc", dataMap });
const entry = (result: GoldenResult, id: string) => result.index.entries.find((e) => e.id === id);
const html = (result: GoldenResult, id: string) => result.files.get(`${id}.html`);

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "golden-"));
  await put(
    "packages/usa-card/src/usa-card.twig",
    '<div class="usa-card {{ modifier }}">   \n\n\n\n  <h2>{{ heading.text }} {{ heading.level }}</h2>\n' +
      '  {% include "@components/usa-tag/src/usa-tag.twig" %}\n</div>\n',
  );
  await put(
    "packages/usa-card/src/content/usa-card.json",
    '{ "heading": { "text": "Card", "level": 2 } }',
  );
  await put(
    "packages/usa-card/src/content/usa-card~flag.json",
    '{ "modifier": "usa-card--flag", "heading": { "text": "Flag" } }',
  );
  await put("packages/usa-tag/src/usa-tag.twig", '<span class="usa-tag">tag</span>');
  await put("packages/usa-case/src/b.twig", "lower");
  await put("packages/usa-case/src/B-x.twig", "upper");
  await put("packages/usa-tag/src/_usa-tag-partial.twig", "partial");
  await put("packages/usa-tag/src/_includes/usa-tag-inner.twig", "inner");
  await put(
    "packages/usa-card/src/usa-card--sub/usa-card--sub.twig",
    "<ul>{% for i in items %}<li>{{ i }}</li>{% endfor %}<li>{{ modifier }}</li></ul>",
  );
  await put("packages/usa-card/src/usa-card--sub/usa-card--sub.json", '{ "items": ["a", "b"] }');
  await put("packages/usa-card/src/usa-card--sub/usa-card--sub~v.json", '{ "modifier": "v" }');
  await put("packages/usa-tag/src/test/usa-tag-test.twig", "test");
  await put("packages/usa-broken/src/usa-broken.twig", "{% if %}");
  await put("packages/templates/usa-page/usa-page.twig", "<body>{{ title }}</body>");
  await put("packages/templates/usa-page/usa-page.json", '{ "title": "Page" }');
  await put("packages/usa-mask/src/usa-mask.twig", '<input value="{{ mask }}">');
  await put("packages/usa-mask/src/content/usa-mask-ssn.json", '{ "mask": "ssn" }');
});

afterAll(() => rm(root, { recursive: true, force: true }));

const mapped = {
  "packages/usa-mask/src/content/usa-mask-ssn.json": {
    template: "packages/usa-mask/src/usa-mask.twig",
  },
};

describe("renderGolden", () => {
  it("renders the base JSON and each variant deep-merged over it", async () => {
    const result = await render(mapped);

    expect(html(result, "usa-card/usa-card")).toContain("<h2>Card 2</h2>");
    expect(html(result, "usa-card/usa-card~flag")).toContain(
      '<div class="usa-card usa-card--flag">',
    );
    // The variant overrides heading.text but inherits heading.level from the base.
    expect(html(result, "usa-card/usa-card~flag")).toContain("<h2>Flag 2</h2>");
    expect(entry(result, "usa-card/usa-card~flag")).toMatchObject({
      package: "usa-card",
      template: "packages/usa-card/src/usa-card.twig",
      contentFile: "packages/usa-card/src/content/usa-card~flag.json",
      variant: "usa-card~flag",
      kind: "fragment",
    });
  });

  it("merges a variant of a template whose own name contains -- over that template's base JSON", async () => {
    expect(html(await render(mapped), "usa-card/usa-card--sub~v")).toBe(
      "<ul><li>a</li><li>b</li><li>v</li></ul>\n",
    );
  });

  it("resolves @components includes", async () => {
    expect(html(await render(mapped), "usa-card/usa-card")).toContain(
      '<span class="usa-tag">tag</span>',
    );
  });

  it("renders a template without data once, and skips partials and tests", async () => {
    const ids = (await render(mapped)).index.entries.map((e) => e.id);

    expect(ids).toContain("usa-tag/usa-tag");
    expect(ids.filter((id) => id.startsWith("usa-tag/"))).toEqual(["usa-tag/usa-tag"]);
    expect(entry(await render(mapped), "usa-tag/usa-tag")?.contentFile).toBeNull();
  });

  it("marks full documents as pages", async () => {
    expect(entry(await render(mapped), "templates/usa-page")).toMatchObject({ kind: "page" });
  });

  it("pairs explicitly mapped data files, rendered without a base merge", async () => {
    const result = await render(mapped);

    expect(html(result, "usa-mask/usa-mask-ssn")).toContain('value="ssn"');
  });

  it("fails loudly on a data file that is neither paired nor mapped", async () => {
    await expect(render({})).rejects.toThrow(/usa-mask-ssn\.json/);
  });

  it.each([
    ["names a template that doesn't exist", { template: "packages/usa-mask/src/missing.twig" }],
  ])("fails loudly when a data map entry %s", async (_label, mapping) => {
    const key = "packages/usa-mask/src/content/usa-mask-ssn.json";

    await expect(render({ [key]: mapping })).rejects.toThrow(/missing\.twig/);
  });

  it("fails loudly when a data map key is not a data file", async () => {
    await expect(
      render({ ...mapped, "packages/usa-mask/src/content/gone.json": { ignore: "x" } }),
    ).rejects.toThrow(/gone\.json/);
  });

  it("sorts entries by code unit, independent of locale", async () => {
    const ids = (await render(mapped)).index.entries.map((e) => e.id);

    expect(ids).toEqual([...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });

  it("lists templates that fail to render, with their error", async () => {
    const { index } = await render(mapped);

    expect(index.failures).toEqual([
      expect.objectContaining({ template: "packages/usa-broken/src/usa-broken.twig" }),
    ]);
    expect(index.failures[0].error.length).toBeGreaterThan(0);
  });

  it("normalizes only trailing whitespace and blank-line runs", async () => {
    expect(html(await render(mapped), "usa-card/usa-card")).toMatch(
      /^<div class="usa-card ">\n\n {2}<h2>/,
    );
  });

  it("is byte-identical across runs, with matching sha256 values", async () => {
    const [a, b] = [await render(mapped), await render(mapped)];

    expect(JSON.stringify(a.index)).toBe(JSON.stringify(b.index));
    expect([...a.files]).toEqual([...b.files]);
    expect(a.index.entries.every((e) => /^[0-9a-f]{64}$/.test(e.sha256))).toBe(true);
  });
});

describe("writeGolden", () => {
  const result = (failures: GoldenResult["index"]["failures"]): GoldenResult => ({
    index: { ref: "v0.0.1", commit: "abc", entries: [], failures },
    files: new Map([["usa-new/usa-new.html", "<p>new</p>\n"]]),
  });

  it("replaces the golden directory when every template rendered", async () => {
    const out = path.join(root, "out-ok");
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, "stale.html"), "old");

    await expect(writeGolden(out, result([]))).resolves.toBe(true);

    expect(await readFile(path.join(out, "usa-new/usa-new.html"), "utf8")).toBe("<p>new</p>\n");
    await expect(readFile(path.join(out, "stale.html"))).rejects.toThrow();
  });

  it("keeps the previously written files when any template failed", async () => {
    const out = path.join(root, "out-failed");
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, "kept.html"), "old");

    const written = await writeGolden(
      out,
      result([{ template: "t.twig", contentFile: null, error: "boom" }]),
    );

    expect(written).toBe(false);
    expect(await readFile(path.join(out, "kept.html"), "utf8")).toBe("old");
  });
});
