import { describe, expect, it } from "vitest";
import { extractUtilityClasses } from "./utility-css.js";

describe("extractUtilityClasses", () => {
  it.each([
    [
      "a single-class rule",
      ".margin-top-2{margin-top:1rem}",
      [{ class: "margin-top-2", css: "margin-top: 1rem" }],
    ],
    [
      "a rule with several declarations",
      ".margin-x-auto{margin-left:auto;margin-right:auto}",
      [{ class: "margin-x-auto", css: "margin-left: auto; margin-right: auto" }],
    ],
    [
      "a selector list, by its first class",
      "img.add-aspect-1x1,.add-aspect-1x1>img{height:100%}.add-aspect-1x1>*{position:absolute}",
      [{ class: "add-aspect-1x1", css: "height: 100%" }],
    ],
    [
      "a class with no rule of its own, by the first rule that styles it",
      ".add-aspect-4x3>*{position:absolute}",
      [{ class: "add-aspect-4x3", css: "position: absolute" }],
    ],
  ])("reads %s", (_case, css, expected) => {
    expect(extractUtilityClasses(css)).toEqual(expected);
  });

  it("lists responsive and state prefixes as variants of the class, not as classes", () => {
    const css =
      ".bg-red{background-color:#e52207}.hover\\:bg-red:hover{background-color:#e52207}" +
      ".border-1px{border:1px solid}" +
      "@media all and (min-width: 40em){.tablet\\:border-1px{border:1px solid}" +
      ".tablet\\:hover\\:border-1px:hover{border:1px solid}}";

    expect(extractUtilityClasses(css)).toEqual([
      { class: "bg-red", css: "background-color: #e52207", variants: ["hover:"] },
      { class: "border-1px", css: "border: 1px solid", variants: ["tablet:", "tablet:hover:"] },
    ]);
  });

  it.each([
    ["a media query", "@media all and (min-width: 64em)"],
    ["a supports rule", "@supports (aspect-ratio: 1)"],
  ])("keeps a class's own declarations, not the ones %s changes", (_case, atRule) => {
    const css = `.grid-container{max-width:64rem}${atRule}{.grid-container{padding-left:2rem}}`;

    expect(extractUtilityClasses(css)).toEqual([
      { class: "grid-container", css: "max-width: 64rem" },
    ]);
  });
});
