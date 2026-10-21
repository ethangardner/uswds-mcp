import { describe, it, expect } from "vitest";
import { validate } from "../index.js";
import { ReportSchema } from "../report.js";

/** Wrap markup in a Lit component; the markup starts on line 5 of the file. */
const component = (markup: string, imports = 'import { html, LitElement } from "lit";') =>
  [
    imports,
    "",
    "export class MyThing extends LitElement {",
    "  render() {",
    `    return html\`${markup}\`;`,
    "  }",
    "}",
    "",
  ].join("\n");

const LINE = 5;
const COLUMN_OFFSET = "    return html`".length;
const ruleIds = (messages: { ruleId: string }[]) =>
  [...new Set(messages.map((m) => m.ruleId))].sort();

describe("Lit frontend", () => {
  it.each([
    [
      "a class typo",
      '<div class="usa-alert"><div class="usa-alert__body"><h4 class="usa-alert__header">Hi</h4></div></div>',
    ],
    [
      "missing ARIA",
      '<div class="usa-accordion"><h4 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" aria-controls="a">T</button></h4><div id="a" class="usa-accordion__content">C</div></div>',
    ],
    ["a broken id reference", '<label class="usa-label" for="nope">Name</label>'],
    ["a valid component", '<button class="usa-button" type="button">Save</button>'],
  ])("matches the HTML report for %s, at the right .ts position", async (_name, markup) => {
    const html = await validate(markup);
    const lit = await validate(component(markup), { format: "lit" });

    expect(lit.format).toBe("lit");
    expect(ruleIds(lit.messages)).toEqual(ruleIds(html.messages));
    for (const [h, l] of html.messages.map((m, i) => [m, lit.messages[i]] as const)) {
      expect({ line: l.line, column: l.column }).toEqual({
        line: LINE + h.line - 1,
        column: h.column + COLUMN_OFFSET,
      });
    }
    expect(ReportSchema.safeParse(lit).success).toBe(true);
  });

  it("maps positions across expressions that span lines", async () => {
    const source = component('<p>${\n  label\n}</p>\n<div class="usa-zzz">x</div>');
    const [message] = (await validate(source, { format: "lit" })).messages;

    expect(message).toMatchObject({ ruleId: "uswds/class-known", line: LINE + 3, column: 13 });
  });

  it.each([
    ["a dynamic class", "<div class=${cls}>x</div>"],
    [
      "a dynamic modifier next to a static base",
      '<button type="button" class="usa-button usa-button--${variant}">x</button>',
    ],
    [
      "dynamic ARIA state and a dynamic id reference",
      '<div class="usa-accordion"><h4 class="usa-accordion__heading"><button type="button" class="usa-accordion__button" aria-expanded=${open} aria-controls=${id}>T</button></h4><div id=${id} class="usa-accordion__content">C</div></div>',
    ],
    ["text content", '<button class="usa-button" type="button">${label}</button>'],
  ])("never errors on %s", async (_name, markup) => {
    const report = await validate(component(markup), { format: "lit" });

    expect(report.messages.filter((m) => m.severity === "error")).toEqual([]);
  });

  it("still checks static class tokens beside a dynamic one", async () => {
    const report = await validate(component('<p class="usa-zzz ${x}">x</p>'), { format: "lit" });

    expect(report.messages).toEqual([expect.objectContaining({ ruleId: "uswds/class-known" })]);
  });

  it("drops .prop and @event bindings and treats ?attr as a boolean attribute", async () => {
    const markup =
      '<input class="usa-input" id="i" type="text" aria-label="x" .value=${v} @input=${on} ?disabled=${off}>';

    expect((await validate(component(markup), { format: "lit" })).messages).toEqual([]);
  });

  it("validates nested templates as separate fragments", async () => {
    const markup = '<div>${ok ? html`<p class="usa-zzz">x</p>` : nothing}</div>';
    const report = await validate(component(markup), { format: "lit" });

    expect(report.messages).toEqual([
      expect.objectContaining({ ruleId: "uswds/class-known", line: LINE }),
    ]);
  });

  it.each([
    [
      "no Lit import",
      'const html = (s: TemplateStringsArray) => s;\nhtml`<p class="usa-zzz"></p>`;',
    ],
    ["svg templates", 'import { svg } from "lit";\nsvg`<g class="usa-zzz"></g>`;'],
    ["no templates", "export const x = 1;"],
  ])("returns an empty report for %s", async (_name, source) => {
    const report = await validate(source, { format: "lit" });

    expect(report).toMatchObject({ valid: true, format: "lit", messages: [] });
  });

  it("accepts lit-html and renamed imports", async () => {
    const source = component(
      '<p class="usa-zzz">x</p>',
      'import { html as h } from "lit-html";',
    ).replace("html`", "h`");

    expect((await validate(source, { format: "lit" })).messages).toHaveLength(1);
  });

  it.each([
    ["an opening and closing tag", '<${tag} class="usa-button" type="button">x</${tag}>'],
    ["an opening tag only", '<div>${a}<${tag} class="usa-button">x</div>'],
    ["a tag name with a dynamic suffix", '<h${level} class="usa-alert__heading">x</h${level}>'],
  ])("reports nothing for an expression in tag-name position: %s", async (_name, markup) => {
    const report = await validate(component(markup), { format: "lit" });

    expect(report.messages).toEqual([]);
  });

  it.each([
    ["lit/static-html.js", 'import { html } from "lit/static-html.js";'],
    ["lit-element", 'import { html } from "lit-element";'],
    ["lit-html/static.js", 'import { html } from "lit-html/static.js";'],
    ["a namespace import", 'import * as lit from "lit";'],
    ["a renamed namespace import", 'import * as L from "lit-html";'],
  ])("recognizes html imported through %s", async (name, imports) => {
    const namespace = /import \* as (\w+)/.exec(imports)?.[1];
    const source = component('<p class="usa-zzz">x</p>', imports).replace(
      "html`",
      namespace ? `${namespace}.html\`` : "html`",
    );

    expect((await validate(source, { format: "lit" })).messages).toHaveLength(1);
  });

  it("does not treat other modules' html as Lit", async () => {
    const source = component('<p class="usa-zzz">x</p>', 'import { html } from "preact";');

    expect((await validate(source, { format: "lit" })).messages).toEqual([]);
  });

  it("reports a diagnostic instead of throwing when the file cannot be parsed", async () => {
    const report = await validate("export const = ;\n}}}{{{ <<<", { format: "lit" });

    expect(report.valid).toBe(false);
    expect(report.messages).toEqual([
      expect.objectContaining({ ruleId: "uswds/lit-parse-error", severity: "error", line: 1 }),
    ]);
  });

  it("parses JSX files without a diagnostic and still validates their templates", async () => {
    const source = [
      'import { html } from "lit";',
      "export const view = <div>hi</div>;",
      'export const t = html`<p class="usa-zzz">x</p>`;',
    ].join("\n");
    const report = await validate(source, { format: "lit" });

    expect(report.messages).toEqual([expect.objectContaining({ ruleId: "uswds/class-known" })]);
  });
});
