import { describe, it, expect } from "vitest";
import { detectFormat } from "./detect.js";

const LIT = 'import { html } from "lit";\nexport const t = html`<p></p>`;';

describe("detectFormat", () => {
  it.each([
    { filename: "page.html", source: "<p>x</p>", format: "html", assumed: false },
    { filename: "page.htm", source: LIT, format: "html", assumed: false },
    { filename: "thing.ts", source: LIT, format: "lit", assumed: false },
    { filename: "thing.js", source: LIT, format: "lit", assumed: false },
    { filename: "thing.mjs", source: LIT, format: "lit", assumed: false },
    { filename: "thing.ts", source: "export const x = 1;", format: "lit", assumed: false },
    { filename: undefined, source: LIT, format: "lit", assumed: false },
    {
      filename: undefined,
      source: '<div class="usa-alert"></div>',
      format: "html",
      assumed: false,
    },
    { filename: undefined, source: 'import { html } from "lit";', format: "html", assumed: true },
    { filename: undefined, source: "const t = html`<p></p>`;", format: "html", assumed: true },
    { filename: "notes.txt", source: "<p>x</p>", format: "html", assumed: true },
  ])(
    "$filename with $source → $format (assumed: $assumed)",
    ({ filename, source, format, assumed }) => {
      expect(detectFormat(source, filename)).toEqual({ format, assumed });
    },
  );
});
