import { describe, it, expect } from "vitest";
import { extractClassVocabulary } from "./class-vocabulary.js";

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
  });

describe("extractClassVocabulary", () => {
  it("groups blocks, elements, and modifiers, resolving & against the parent", () => {
    expect(vocabulary().blocks["usa-accordion"]).toEqual({
      elements: ["button", "content", "heading"],
      modifiers: ["bordered"],
      elementModifiers: {},
      sources: ["golden", "scss"],
    });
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
      "usa-card",
      "usa-card--flag",
      "usa-card__media--exdent",
      "usa-focus",
      "usa-js-hook",
    ]);
  });
});
