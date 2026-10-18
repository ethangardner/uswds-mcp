import { describe, it, expect } from "vitest";
import { extractClassVocabulary, extractCssClasses } from "./class-vocabulary.js";

const scss = `
// .usa-commented-out { }
/* .usa-also-commented { } */
.usa-accordion {
  color: red;
  &__heading { margin: 0; }
  &--bordered .usa-accordion__content { border: 1px; }
  @include at-media("tablet") {
    &__button:hover, &__button[aria-expanded="false"] { color: blue; }
  }
}
.usa-alert--#{$name} { color: red; }
@mixin thing { &__orphan { color: red; } &.usa-focus { outline: 0; } }
.usa-card__media--exdent,
.usa-card:not(.usa-card--flag) { @extend .usa-not-a-selector; }
`;

const vocabulary = () =>
  extractClassVocabulary({
    scss: [{ file: "packages/usa-x/src/styles/_x.scss", text: scss }],
    html: ['<div class="usa-js-hook usa-accordion  grid-row">', "<p class='usa-card'>"],
    css: ["usa-alert--info", "usa-accordion", "margin-top-2", "tablet:grid-col-6"],
  });

describe("extractClassVocabulary", () => {
  it("groups blocks, elements, and modifiers, resolving & against the parent", () => {
    expect(vocabulary().blocks["usa-accordion"]).toEqual({
      elements: ["button", "content", "heading"],
      modifiers: ["bordered"],
      elementModifiers: {},
      sources: ["css", "golden", "scss"],
    });
  });

  it("adds compiled-CSS usa-* classes and keeps other compiled classes as utilities", () => {
    const { blocks, utilities } = vocabulary();

    expect(blocks["usa-alert"]).toMatchObject({ modifiers: ["info"], sources: ["css"] });
    expect(utilities).toEqual(["margin-top-2", "tablet:grid-col-6"]);
  });

  it("records element modifiers under their element", () => {
    expect(vocabulary().blocks["usa-card"]).toMatchObject({
      elements: ["media"],
      modifiers: ["flag"],
      elementModifiers: { media: ["exdent"] },
    });
  });

  it("lists interpolated and parentless selectors as unresolved, never guessing", () => {
    expect(vocabulary().unresolved).toEqual([
      { file: "packages/usa-x/src/styles/_x.scss", line: 12, selector: ".usa-alert--#{$name}" },
      { file: "packages/usa-x/src/styles/_x.scss", line: 13, selector: "&__orphan" },
    ]);
    expect(vocabulary().all).not.toContain("usa-alert--");
  });

  it.each([
    ["&__x under an interpolated parent", ".usa-alert--#{$n} { &__x { a: b; } }", "&__x"],
    ["&--x under an interpolated parent", ".usa-alert-#{$n} { &--x { a: b; } }", "&--x"],
  ])("lists %s as unresolved instead of dropping it", (_name, text, selector) => {
    const { unresolved, all } = extractClassVocabulary({
      scss: [{ file: "f.scss", text }],
      html: [],
    });

    expect(unresolved).toContainEqual({ file: "f.scss", line: 1, selector });
    expect(all).toEqual([]);
  });

  it.each([
    ["an unterminated interpolation", ".usa-a { color: red; }\n.usa-b-#{$name"],
    ["a lone interpolation opener", ".usa-a { &__x { b: #{ "],
  ])(
    "terminates on %s and lists it as unresolved",
    (_name, text) => {
      const { unresolved, all } = extractClassVocabulary({
        scss: [{ file: "f.scss", text }],
        html: [],
      });

      expect(unresolved.length).toBeGreaterThan(0);
      expect(all).toContain("usa-a");
    },
    2000,
  );

  it("includes golden-only classes with source golden, and ignores comments and @extend", () => {
    const { all, blocks } = vocabulary();

    expect(blocks["usa-js-hook"]).toMatchObject({ sources: ["golden"] });
    expect(all).not.toEqual(expect.arrayContaining(["usa-commented-out"]));
    expect(all).not.toContain("usa-also-commented");
    expect(all).not.toContain("usa-not-a-selector");
    expect(all).not.toContain("grid-row");
  });

  it("produces a sorted flat list of every class", () => {
    expect(vocabulary().all).toEqual([
      "usa-accordion",
      "usa-accordion--bordered",
      "usa-accordion__button",
      "usa-accordion__content",
      "usa-accordion__heading",
      "usa-alert--info",
      "usa-card",
      "usa-card--flag",
      "usa-card__media--exdent",
      "usa-focus",
      "usa-js-hook",
    ]);
  });
});

describe("extractCssClasses", () => {
  it("unescapes prefixes and ignores attribute selectors, strings, and declarations", () => {
    const css = `
      /* .commented { } */
      .margin-top-2{margin-top:1rem}
      @media all and (min-width:40em){.tablet\\:grid-col-6{width:50%}}
      .hover\\:bg-black:hover{background:url("../img/x.svg")}
      a[href$=".pdf"],.usa-link--external::after{content:".x"}
      .grid-col-1\\/2{flex:0}
    `;

    expect(extractCssClasses(css)).toEqual([
      "grid-col-1/2",
      "hover:bg-black",
      "margin-top-2",
      "tablet:grid-col-6",
      "usa-link--external",
    ]);
  });
});
