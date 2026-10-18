import { describe, it, expect } from "vitest";
import { extractJsGenerated } from "./js-generated.js";

const js = `
const { prefix: PREFIX } = require("../../uswds-core/src/js/config");
const WIDGET_CLASS = \`\${PREFIX}-widget\`;
const INPUT_CLASS = \`\${WIDGET_CLASS}__input\`;
const BUTTON_WRAPPER_CLASS = \`\${INPUT_CLASS}-button__wrapper\`;
const PRISTINE = WIDGET_CLASS + "--pristine";
const AUTHORED = \`\${PREFIX}-widget__select\`;
const QUERIED_ONLY = \`.\${PREFIX}-widget__legacy\`;
const markup = \`<span class="\${INPUT_CLASS}-status usa-sr-only"></span>\`;
el.classList.add(\`\${PREFIX}-\${variant}\`);
`;

const result = () =>
  extractJsGenerated({
    packages: [{ name: "usa-widget", file: "packages/usa-widget/src/index.js", text: js }],
    authored: new Set(["usa-widget", "usa-widget__select", "usa-sr-only"]),
    examples: {
      "usa-widget":
        '<div class="usa-widget">\n  <select class="usa-widget__select"></select>\n</div>\n',
    },
  });

describe("extractJsGenerated", () => {
  it("resolves chained template literals and concatenation through PREFIX", () => {
    expect(Object.keys(result().classes)).toEqual([
      "usa-widget--pristine",
      "usa-widget__input",
      "usa-widget__input-button__wrapper",
      "usa-widget__input-status",
    ]);
  });

  it("records the package and the source line of each class", () => {
    expect(result().classes["usa-widget__input"]).toEqual({
      package: "usa-widget",
      source: "packages/usa-widget/src/index.js:4",
    });
  });

  it("ignores classes JS only queries as selectors", () => {
    expect(result().classes).not.toHaveProperty("usa-widget__legacy");
  });

  it("excludes classes that golden renders author", () => {
    expect(result().classes).not.toHaveProperty("usa-widget__select");
    expect(result().classes).not.toHaveProperty("usa-sr-only");
  });

  it("lists unresolvable expressions next to a class", () => {
    expect(result().unresolved).toEqual([
      { source: "packages/usa-widget/src/index.js:10", expression: "variant" },
    ]);
  });

  it("keeps each package's default golden render as the source-markup example", () => {
    expect(result().examples["usa-widget"]).toContain('<select class="usa-widget__select">');
  });
});
