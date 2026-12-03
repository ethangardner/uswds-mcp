import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sitePage, writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { ColorGuidance } from "../types.js";

/** A color guidance page as the site has it, under its own permalink. */
const page = (
  slug: string,
  title: string,
  lead: string,
  body: string,
  frontMatter: string[] = [],
) =>
  sitePage(
    [
      `permalink: /design-tokens/color/${slug === "landing" ? "" : `${slug}/`}`,
      "layout: styleguide",
      `title: ${title}`,
      "category: Design tokens",
      `lead: ${lead}`,
      "type: docs",
      ...frontMatter,
    ],
    body,
  );

/** The pointer the loader leaves where it drops a loop over the site's token data. */
const TOKEN_DATA_POINTER = "Token data: use `get_design_tokens` with category `color`.";

/** The note the loader leaves where a page prints a block it captured, such as a figure. */
const RENDERED_EXAMPLE_NOTE = "(Rendered example omitted.)";

const SLUGS = [
  "overview",
  "theme-tokens",
  "state-tokens",
  "system-tokens",
  "system-palette-adjust",
  "landing",
];

const OVERVIEW_BODY =
  "{% assign colors = site.data.tokens.color %}\n\n<style>.swatch { color: red; }</style>\n\n## Magic number\nA magic number of 50+ results in AA contrast.\n\n{% capture gray-grade %}\n  <div>5</div>\n  <div>10</div>\n{% endcapture %}\n{{ gray-grade }}\n  \n<div>Readable HTML text.</div>";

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

/**
 * Mirrors the real page: an include that takes arguments, a loop-rendered token table, a code
 * example with HTML in it, and a usage table whose token links stand for any color token.
 */
const THEME_TOKENS_BODY = `{% include tokens/get-system-colors.html %}

{% include tokens/customize-color-token.html token_type="theme" example_token="primary-vivid" example_value="blue-warm-50v" %}

## Theme color tokens table
<table><thead><tr><th>Token</th></tr></thead><tbody>{% for item in colors.theme %}<tr><td>{{ item.token }}</td></tr>{% endfor %}</tbody></table>

## Using theme color tokens
\`\`\`
// utility
<div class="bg-primary">...</div>
\`\`\`

<table><thead><tr><th>Context</th><th>Usage</th></tr></thead>
<tbody><tr><th>utility</th><td>.bg-<a href="{{ site.baseurl }}/x/" class="token">color</a></td></tr></tbody></table>`;

const INCLUDES: Record<string, string> = {
  "tokens/get-system-colors.html": "{% assign system-colors = site.data.tokens.color.system %}",
  "tokens/customize-color-token.html": `## Customizing {{ include.token_type }} color tokens
Set unused {{ include.token_type}} colors to \`false\`.

\`\`\`
$theme-color-{{ include.example_token }}: "{{ include.example_value }}",
<div class="bg-{{ include.example_token }}">
\`\`\``,
};

/** A code example that shows an include tag, which must stay as written. */
const INCLUDE_EXAMPLE_BODY = "```\n{% include tokens/get-system-colors.html %}\n```";

/** Valid pages beyond the six real ones, each with one case the cleanup must handle. */
const EDGE_BODIES: Record<string, string> = {
  // Includes the loader can't use: one that doesn't exist, and one outside `_includes`.
  "bad-includes":
    "Before.\n{% include missing.html %}\nMiddle.\n{% include ../outside.html %}\nAfter.",
  "include-example": INCLUDE_EXAMPLE_BODY,
  // A hand-written row and a loop-rendered row in one table.
  "mixed-table":
    "<table><thead><tr><th>Token</th></tr></thead><tbody><tr><td>static</td></tr>" +
    "{% for item in colors %}<tr><td>{{ item }}</td></tr>{% endfor %}</tbody></table>",
};

const BODIES: Record<string, string> = {
  ...EDGE_BODIES,
  overview: OVERVIEW_BODY,
  "system-tokens": SYSTEM_TOKENS_BODY,
  "theme-tokens": THEME_TOKENS_BODY,
  landing: "",
};

/** The landing page has no body; its front matter lists the guidance pages and one other page. */
const FRONT_MATTER: Record<string, string[]> = {
  landing: [
    "subnav:",
    "  - href: /design-tokens/color/overview/",
    "  - href: /design-tokens/color/theme-tokens/",
    "  - href: /design-tokens/spacing/",
  ],
};

/** Pages whose loop tags don't pair up; none of their prose may be lost. */
const UNBALANCED_BODIES: Record<string, string> = {
  "stray-endfor": "Before.\n{% endfor %}\nMiddle.\n{% for i in x %}Row.{% endfor %}\nAfter.",
  "unclosed-for": "Before.\n{% for i in x %}Row.{% endfor %}\nMiddle.\n{% for i in y %}\nAfter.",
};

/**
 * Pages the loader must skip, including one whose YAML won't parse, and one that omits `lead`,
 * which it must keep.
 */
const EXTRA_FILES: Record<string, string> = {
  "wrong-layout": sitePage(["permalink: /x/", "layout: page", "title: X", "type: docs"]),
  "wrong-type": sitePage(["permalink: /x/", "layout: styleguide", "title: X", "type: blog"]),
  "no-permalink": sitePage(["layout: styleguide", "title: X", "type: docs"]),
  "no-title": sitePage(["permalink: /t/", "layout: styleguide", "type: docs"]),
  "bad-yaml": sitePage(["permalink: /z/", "layout: styleguide", "title: [unclosed", "type: docs"]),
  "no-lead": sitePage(["permalink: /y/", "layout: styleguide", "title: Y", "type: docs"]),
};

let cleanup: () => Promise<void>;
let guidance: Map<string, ColorGuidance>;
let warnings: string;

beforeAll(async () => {
  const fixture = await pinnedSiteFixture();
  cleanup = fixture.cleanup;
  await writeTree(
    Object.fromEntries([
      ...Object.entries(INCLUDES).map(([name, text]) => [`_includes/${name}`, text]),
      ["outside.html", "Outside the includes directory."],
      ...Object.entries(EXTRA_FILES).map(([slug, text]) => [
        `pages/design-tokens/color/${slug}.md`,
        text,
      ]),
      ...[...SLUGS, ...Object.keys(UNBALANCED_BODIES), ...Object.keys(EDGE_BODIES)].map((slug) => [
        `pages/design-tokens/color/${slug}.md`,
        page(
          slug,
          slug === "overview" ? "Using color" : slug,
          `Lead for ${slug}.`,
          BODIES[slug] ?? UNBALANCED_BODIES[slug] ?? `Guidance for ${slug}.`,
          FRONT_MATTER[slug],
        ),
      ]),
    ]),
    fixture.siteRoot,
  );

  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const { loadColorGuidance } = await import("./color-guidance.js");
  guidance = await loadColorGuidance();
  warnings = stderr.mock.calls.map(([text]) => String(text)).join("");
  stderr.mockRestore();
});

afterAll(async () => cleanup());

describe("loadColorGuidance", () => {
  it("loads each color design-token page with its title, lead and guidance body", () => {
    expect([...guidance.keys()].sort()).toEqual(
      [...SLUGS, ...Object.keys(UNBALANCED_BODIES), ...Object.keys(EDGE_BODIES), "no-lead"].sort(),
    );
    expect(guidance.get("overview")).toEqual({
      slug: "overview",
      title: "Using color",
      lead: "Lead for overview.",
      permalink: "/design-tokens/color/overview/",
      body: [
        "## Magic number",
        "A magic number of 50+ results in AA contrast.",
        "",
        RENDERED_EXAMPLE_NOTE,
        "",
        "Readable HTML text.",
      ].join("\n"),
    });
  });

  it("replaces generated palette loops with a pointer and rebuilds tables as Markdown", () => {
    expect(guidance.get("system-tokens")?.body).toBe(
      [
        TOKEN_DATA_POINTER,
        "",
        "## Using color tokens",
        "",
        "| Context | Usage |",
        "| --- | --- |",
        "| mixin background-color | @include u-bg(color) \\| u-bg('gray-30') |",
      ].join("\n"),
    );
  });

  it("inlines includes, keeps HTML in code examples and marks token placeholders", () => {
    expect(guidance.get("theme-tokens")?.body).toBe(
      [
        "## Customizing theme color tokens",
        "Set unused theme colors to `false`.",
        "",
        "```",
        '$theme-color-primary-vivid: "blue-warm-50v",',
        '<div class="bg-primary-vivid">',
        "```",
        "",
        "## Theme color tokens table",
        "",
        TOKEN_DATA_POINTER,
        "",
        "## Using theme color tokens",
        "```",
        "// utility",
        '<div class="bg-primary">...</div>',
        "```",
        "",
        "| Context | Usage |",
        "| --- | --- |",
        "| utility | .bg-{color} |",
      ].join("\n"),
    );
  });

  it("lists the guidance pages on a landing page that has no body of its own", () => {
    expect(guidance.get("landing")?.body).toBe(
      "Color guidance pages: `overview`, `theme-tokens`. Get one with `get_color_guidance`.",
    );
  });

  it("drops an include it can't read, warning about it, and keeps the page's prose", () => {
    expect(guidance.get("bad-includes")?.body).toBe("Before.\n\nMiddle.\n\nAfter.");
    expect(warnings).toMatch(/Warning: .*include.*missing\.html/);
    expect(warnings).toMatch(/Warning: .*include.*\.\.\/outside\.html/);
  });

  it("keeps the token-data pointer for a table that also has hand-written rows", () => {
    expect(guidance.get("mixed-table")?.body).toBe(
      ["| Token |", "| --- |", "| static |", "", TOKEN_DATA_POINTER].join("\n"),
    );
  });

  it("keeps an include tag shown in a code example as written", () => {
    expect(guidance.get("include-example")?.body).toBe(INCLUDE_EXAMPLE_BODY);
  });

  it.each(Object.keys(UNBALANCED_BODIES))(
    "keeps all prose on %s and still drops the balanced loop",
    (slug) => {
      const body = guidance.get(slug)?.body;

      expect(body).toMatch(/Before\.[\s\S]*Middle\.[\s\S]*After\./);
      expect(body).not.toContain("Row.");
    },
  );

  it.each(["wrong-layout", "wrong-type", "no-permalink", "no-title"])(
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
