import { afterEach, describe, it, expect, vi } from "vitest";
import { validate } from "../../index.js";
import { loadReferenceData } from "../../data.js";
import * as deprecations from "../../specs/deprecations.js";
import { DeprecationSchema, loadDeprecations } from "../../specs/deprecations.js";

const RULE = "uswds/deprecated";
const only = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId === RULE);

describe(RULE, () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    {
      name: "a deprecated class",
      html: '<nav class="usa-breadcrumb usa-breadcrumb--wrap" aria-label="Breadcrumbs"></nav>',
      expected: {
        severity: "warning",
        message: expect.stringMatching(
          /^"usa-breadcrumb--wrap" is deprecated since USWDS 3\.14\.0\./,
        ),
        expected: expect.stringContaining("usa-breadcrumb--truncate"),
        source: expect.stringMatching(
          /^packages\/usa-breadcrumb\/src\/styles\/_usa-breadcrumb\.scss:\d+$/,
        ),
      },
    },
    {
      name: "a deprecated component with no replacement",
      html: '<ul class="usa-checklist"><li class="usa-checklist__item">x</li></ul>',
      expected: {
        severity: "warning",
        message: expect.stringContaining("no replacement"),
      },
    },
    {
      name: "a deprecated attribute",
      html: '<svg class="usa-icon" aria-hidden="true" role="img"><use xlink:href="sprite.svg#x"></use></svg>',
      expected: { severity: "warning", expected: 'href="…"' },
    },
    {
      name: "a use-with-caution component",
      html: '<input class="usa-input usa-masked" id="ssn" type="text" placeholder="___-__-____">',
      expected: {
        severity: "info",
        component: "input-mask",
        docsUrl: "https://designsystem.digital.gov/components/input-mask/",
        message: expect.stringContaining('"use with caution"'),
      },
    },
  ])("reports $name", async ({ html, expected }) => {
    expect(await only(html)).toEqual([expect.objectContaining(expected)]);
  });

  describe("deprecated attribute positions", () => {
    const USE = '<use xlink:href="sprite.svg#x"></use>';
    const lit = (body: string) =>
      `import { html } from "lit";\n\nrender() {\n  return html\`${body}\`;\n}\n`;

    it.each([
      { name: "one line", format: "html", source: `<svg>${USE}</svg>` },
      {
        name: "later lines",
        format: "html",
        source: `<div>\n  <svg\n    class="usa-icon">\n      ${USE}\n  </svg>\n</div>`,
      },
      { name: "a Lit template on one line", format: "lit", source: lit(`<svg>${USE}</svg>`) },
      {
        name: "a Lit template spanning lines",
        format: "lit",
        source: lit(`<div>\n  <svg>\n    ${USE}\n  </svg>\n</div>`),
      },
    ] as const)("points at the attribute name in $name", async ({ format, source }) => {
      const [m] = (await validate(source, { format })).messages.filter((x) => x.ruleId === RULE);
      const start = source.indexOf("xlink:href");
      const upTo = source.slice(0, start).split("\n");
      const end = upTo.at(-1)!.length + 1 + "xlink:href".length;

      expect({
        line: m.line,
        column: m.column,
        endLine: m.endLine,
        endColumn: m.endColumn,
      }).toEqual({
        line: upTo.length,
        column: upTo.at(-1)!.length + 1,
        endLine: upTo.length,
        endColumn: end,
      });
    });
  });

  it("does not say 'Use undefined' for an attribute with no replacement", async () => {
    const entries = [{ attribute: "data-old", since: "3.0.0", source: "s" }];
    vi.spyOn(deprecations, "loadDeprecations").mockReturnValue(entries);

    const [m] = await only('<div data-old="x"></div>');

    expect(m.message).toBe("data-old is deprecated since USWDS 3.0.0. USWDS names no replacement.");
    expect(m.expected).toBeUndefined();
  });

  it("says nothing about stable components", async () => {
    expect(await only('<button class="usa-button" type="button">Go</button>')).toEqual([]);
  });

  it("has lifecycle data for the ref", () => {
    expect(loadReferenceData().lifecycle["usa-input-mask"]).toMatchObject({
      status_major: "released",
      status_minor: "use with caution",
    });
  });
});

describe("deprecated.json", () => {
  it("is schema-valid, and every entry cites a source", () => {
    const entries = loadDeprecations();

    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(DeprecationSchema.safeParse(entry).success).toBe(true);
      expect(entry.source.length).toBeGreaterThan(0);
    }
  });

  it("rejects an entry without a source or with both a class and an attribute", () => {
    expect(DeprecationSchema.safeParse({ class: "usa-x", since: "3.0.0" }).success).toBe(false);
    expect(
      DeprecationSchema.safeParse({ class: "usa-x", attribute: "y", since: "3.0.0", source: "s" })
        .success,
    ).toBe(false);
  });
});
