import { describe, expect, it } from "vitest";
import { extractUtilityClasses } from "./utility-css.js";

describe("extractUtilityClasses", () => {
  it.each([
    [
      "a single-class rule",
      ".margin-top-2{margin-top:1rem}",
      [
        {
          class: "margin-top-2",
          rules: [{ selector: ".margin-top-2", css: "margin-top: 1rem" }],
        },
      ],
    ],
    [
      "a rule with several declarations",
      ".margin-x-auto{margin-left:auto;margin-right:auto}",
      [
        {
          class: "margin-x-auto",
          rules: [{ selector: ".margin-x-auto", css: "margin-left: auto; margin-right: auto" }],
        },
      ],
    ],
    [
      "every selector and descendant rule for a class",
      "img.add-aspect-1x1,.add-aspect-1x1>img{height:100%}.add-aspect-1x1>*{position:absolute}",
      [
        {
          class: "add-aspect-1x1",
          rules: [
            { selector: "img.add-aspect-1x1", css: "height: 100%" },
            { selector: ".add-aspect-1x1>img", css: "height: 100%" },
            { selector: ".add-aspect-1x1>*", css: "position: absolute" },
          ],
        },
      ],
    ],
    [
      "a compound selector, by its last class",
      ".grid-row{display:flex}.grid-row.grid-gap-2{margin-left:-0.5rem}" +
        ".grid-row.tablet\\:grid-gap-2{margin-left:-0.5rem}",
      [
        { class: "grid-row", rules: [{ selector: ".grid-row", css: "display: flex" }] },
        {
          class: "grid-gap-2",
          rules: [{ selector: ".grid-row.grid-gap-2", css: "margin-left: -0.5rem" }],
          variants: ["tablet:"],
        },
      ],
    ],
    [
      "a descendant's class, by the class it descends from",
      ".a>.b{x:1}",
      [{ class: "a", rules: [{ selector: ".a>.b", css: "x: 1" }] }],
    ],
    [
      "a pseudo-class argument, by the class it qualifies",
      ".x:not(.y){color:red}.x:not(.y,.z){color:blue}",
      [
        {
          class: "x",
          rules: [
            { selector: ".x:not(.y)", css: "color: red" },
            { selector: ".x:not(.y,.z)", css: "color: blue" },
          ],
        },
      ],
    ],
    [
      "an attribute substring rule, for each class whose name contains it",
      ".font-sans-xs{font-size:1rem}[class*=font-mono-]{font-family:Mono}" +
        ".font-mono-3xs{font-size:0.77rem}",
      [
        { class: "font-sans-xs", rules: [{ selector: ".font-sans-xs", css: "font-size: 1rem" }] },
        {
          class: "font-mono-3xs",
          rules: [
            { selector: "[class*=font-mono-]", css: "font-family: Mono" },
            { selector: ".font-mono-3xs", css: "font-size: 0.77rem" },
          ],
        },
      ],
    ],
    [
      "a prefix two rules give, as one variant",
      ".bg-red{color:red}.hover\\:bg-red:hover{color:red}.hover\\:bg-red:focus{color:red}",
      [
        {
          class: "bg-red",
          rules: [{ selector: ".bg-red", css: "color: red" }],
          variants: ["hover:"],
        },
      ],
    ],
  ])("reads %s", (_case, css, expected) => {
    expect(extractUtilityClasses(css)).toEqual(expected);
  });

  it("lists responsive and state prefixes as variants of the class, not as classes", () => {
    const css =
      ".bg-red{background-color:#e52207}.hover\\:bg-red:hover{background-color:#e52207}" +
      ".border-1px{border:1px solid}" +
      "@media all and (min-width:40em){.tablet\\:border-1px{border:1px solid}" +
      ".tablet\\:hover\\:border-1px:hover{border:1px solid}}";

    expect(extractUtilityClasses(css)).toEqual([
      {
        class: "bg-red",
        rules: [{ selector: ".bg-red", css: "background-color: #e52207" }],
        variants: ["hover:"],
      },
      {
        class: "border-1px",
        rules: [{ selector: ".border-1px", css: "border: 1px solid" }],
        variants: ["tablet:", "tablet:hover:"],
      },
    ]);
  });

  it("retains conditional rules with their complete at-rule ancestry", () => {
    const css =
      ".grid-container{max-width:64rem}" +
      "@media all and (min-width:64em){" +
      ".grid-container{padding-left:2rem}" +
      "@supports (container-type:inline-size){.grid-container{max-width:100cqi}}" +
      ".grid-container{padding-right:2rem}}";

    expect(extractUtilityClasses(css)).toEqual([
      {
        class: "grid-container",
        rules: [
          { selector: ".grid-container", css: "max-width: 64rem" },
          {
            selector: ".grid-container",
            css: "padding-left: 2rem",
            atRules: ["@media all and (min-width:64em)"],
          },
          {
            selector: ".grid-container",
            css: "max-width: 100cqi",
            atRules: ["@media all and (min-width:64em)", "@supports (container-type:inline-size)"],
          },
          {
            selector: ".grid-container",
            css: "padding-right: 2rem",
            atRules: ["@media all and (min-width:64em)"],
          },
        ],
      },
    ]);
  });
});
