import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { ColorGuidance } from "../types.js";

const page = (slug: string, title: string, lead: string, body: string) =>
  [
    "---",
    `permalink: /design-tokens/color/${slug === "landing" ? "" : `${slug}/`}`,
    "layout: styleguide",
    `title: ${title}`,
    "category: Design tokens",
    `lead: ${lead}`,
    "type: docs",
    "---",
    body,
  ].join("\n");

const SLUGS = [
  "overview",
  "theme-tokens",
  "state-tokens",
  "system-tokens",
  "system-palette-adjust",
  "landing",
];

const OVERVIEW_BODY =
  "{% assign colors = site.data.tokens.color %}\n\n<style>.swatch { color: red; }</style>\n\n## Magic number\nA magic number of 50+ results in AA contrast.\n\n<div>Readable HTML text.</div>";

/** Mirrors the real page: a generated palette table inside a loop, then a hand-written usage table. */
const SYSTEM_TOKENS_BODY = `{% for family in page.families %}
<div><span class="text-normal"> vivid</span>
<table>
  <thead><tr><th scope="col">Color</th><th scope="col">Token</th></tr></thead>
  <tbody>{% for item in system_colors[family] %}<tr><td>{{ item.token }}</td><td>x</td></tr>{% endfor %}</tbody>
</table>
</div>
{% endfor %}

<table><thead><tr><th>Empty</th></tr></thead><tbody><tr><td></td></tr></tbody></table>

## Using color tokens
<table>
  <thead><tr><th scope="col">Context</th><th scope="col">Usage</th></tr></thead>
  <tbody>
    <tr>
      <th scope="row"><span>mixin</span><br/><span>background-color</span></th>
      <td>@include u-bg(<a href="{{ site.baseurl }}/state-tokens/">color</a>) | u-bg(<code>'gray-30'</code>)</td>
    </tr>
    <tr><td></td><td></td></tr>
  </tbody>
</table>`;

const BODIES: Record<string, string> = {
  overview: OVERVIEW_BODY,
  "system-tokens": SYSTEM_TOKENS_BODY,
};

/** Pages whose loop tags don't pair up; none of their prose may be lost. */
const UNBALANCED_BODIES: Record<string, string> = {
  "stray-endfor": "Before.\n{% endfor %}\nMiddle.\n{% for i in x %}Row.{% endfor %}\nAfter.",
  "unclosed-for": "Before.\n{% for i in x %}Row.{% endfor %}\nMiddle.\n{% for i in y %}\nAfter.",
};

const rawPage = (frontMatter: string[]) => ["---", ...frontMatter, "---", "Body."].join("\n");

/**
 * Pages the loader must skip, including one whose YAML won't parse, and one that omits `lead`,
 * which it must keep.
 */
const EXTRA_FILES: Record<string, string> = {
  "wrong-layout": rawPage(["permalink: /x/", "layout: page", "title: X", "type: docs"]),
  "wrong-type": rawPage(["permalink: /x/", "layout: styleguide", "title: X", "type: blog"]),
  "no-permalink": rawPage(["layout: styleguide", "title: X", "type: docs"]),
  "bad-yaml": rawPage(["permalink: /z/", "layout: styleguide", "title: [unclosed", "type: docs"]),
  "no-lead": rawPage(["permalink: /y/", "layout: styleguide", "title: Y", "type: docs"]),
};

let cleanup: () => Promise<void>;
let guidance: Map<string, ColorGuidance>;

beforeAll(async () => {
  const fixture = await pinnedSiteFixture();
  cleanup = fixture.cleanup;
  await writeTree(
    Object.fromEntries([
      ...Object.entries(EXTRA_FILES).map(([slug, text]) => [
        `pages/design-tokens/color/${slug}.md`,
        text,
      ]),
      ...[...SLUGS, ...Object.keys(UNBALANCED_BODIES)].map((slug) => [
        `pages/design-tokens/color/${slug}.md`,
        page(
          slug,
          slug === "overview" ? "Using color" : slug,
          `Lead for ${slug}.`,
          BODIES[slug] ?? UNBALANCED_BODIES[slug] ?? `Guidance for ${slug}.`,
        ),
      ]),
    ]),
    fixture.siteRoot,
  );

  const { loadColorGuidance } = await import("./color-guidance.js");
  guidance = await loadColorGuidance();
});

afterAll(async () => cleanup());

describe("loadColorGuidance", () => {
  it("loads each color design-token page with its title, lead and guidance body", () => {
    expect([...guidance.keys()].sort()).toEqual(
      [...SLUGS, ...Object.keys(UNBALANCED_BODIES), "no-lead"].sort(),
    );
    expect(guidance.get("overview")).toEqual({
      slug: "overview",
      title: "Using color",
      lead: "Lead for overview.",
      permalink: "/design-tokens/color/overview/",
      body: "## Magic number\nA magic number of 50+ results in AA contrast.\n\nReadable HTML text.",
    });
  });

  it("drops generated palette loops and rebuilds hand-written tables as Markdown tables", () => {
    expect(guidance.get("system-tokens")?.body).toBe(
      [
        "## Using color tokens",
        "",
        "| Context | Usage |",
        "| --- | --- |",
        "| mixin background-color | @include u-bg(color) \\| u-bg('gray-30') |",
      ].join("\n"),
    );
  });

  it.each(Object.keys(UNBALANCED_BODIES))(
    "keeps all prose on %s and still drops the balanced loop",
    (slug) => {
      const body = guidance.get(slug)?.body;

      expect(body).toMatch(/Before\.[\s\S]*Middle\.[\s\S]*After\./);
      expect(body).not.toContain("Row.");
    },
  );

  it.each(["wrong-layout", "wrong-type", "no-permalink"])(
    "skips %s, which is not a color guidance page",
    (slug) => {
      expect(guidance.has(slug)).toBe(false);
    },
  );

  it("skips a page whose front matter won't parse and still loads the valid pages", () => {
    expect(guidance.has("bad-yaml")).toBe(false);
    expect(guidance.get("overview")?.title).toBe("Using color");
  });

  it("defaults a missing lead to an empty string", () => {
    expect(guidance.get("no-lead")?.lead).toBe("");
  });
});
