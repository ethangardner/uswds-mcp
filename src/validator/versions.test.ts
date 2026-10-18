import { describe, it, expect } from "vitest";
import { validate } from "./index.js";
import { availableRefs } from "./data.js";
import { validateMarkupTool } from "../tools/validate-markup.js";
import { main } from "../cli/uswds-validate.js";
import { Readable } from "node:stream";
import type { ContentStore } from "../types.js";

// usa-accordion--icon-end was added in USWDS 3.14.0.
const markup =
  '<div class="usa-accordion usa-accordion--icon-end"><h4 class="usa-accordion__heading">' +
  '<button type="button" class="usa-accordion__button" aria-expanded="false" aria-controls="a">T</button>' +
  '</h4><div id="a" class="usa-accordion__content">C</div></div>';

describe("uswdsVersion", () => {
  it("has at least two committed refs side by side", () => {
    expect(availableRefs()).toEqual(expect.arrayContaining(["v3.13.0", "v3.14.0"]));
  });

  it.each([
    { version: "v3.14.0", errors: [] },
    { version: "v3.13.0", errors: ["uswds/class-known"] },
  ])("validates against $version's vocabulary", async ({ version, errors }) => {
    const report = await validate(markup, { uswdsVersion: version });

    expect(report.uswdsVersion).toBe(version);
    expect(report.messages.filter((m) => m.severity === "error").map((m) => m.ruleId)).toEqual(
      errors,
    );
  });

  it("defaults to the newest committed ref", async () => {
    expect((await validate("<p>x</p>")).uswdsVersion).toBe(availableRefs().at(-1));
  });

  it("rejects an unknown version, listing the available ones", async () => {
    await expect(validate("<p>x</p>", { uswdsVersion: "v2.0.0" })).rejects.toThrow(
      /v2\.0\.0.*v3\.13\.0, v3\.14\.0/,
    );
  });

  it("returns isError from the MCP tool for an unknown version", async () => {
    const result = await validateMarkupTool.handler(
      { markup: "<p>x</p>", uswdsVersion: "v2.0.0" },
      {} as ContentStore,
    );

    expect(result).toMatchObject({
      isError: true,
      content: [{ text: expect.stringContaining("v3.14.0") }],
    });
  });

  it.each([
    { argv: ["--uswds-version", "v2.0.0", "-"], code: 2 },
    { argv: ["--uswds-version", "v3.13.0", "-"], code: 1 },
    { argv: ["--uswds-version", "v3.14.0", "-"], code: 0 },
  ])("CLI $argv exits $code", async ({ argv, code }) => {
    const sink = { write: () => {} };
    const io = { stdin: Readable.from([markup]), stdout: sink, stderr: sink, env: {} };

    expect(await main(argv, io)).toBe(code);
  });

  it("knows deprecated classes that USWDS keeps but no longer styles", async () => {
    const report = await validate(
      '<nav class="usa-breadcrumb usa-breadcrumb--wrap" aria-label="Breadcrumbs"></nav>',
      { uswdsVersion: "v3.14.0" },
    );

    expect(report.messages.map((m) => [m.ruleId, m.severity])).toEqual([
      ["uswds/deprecated", "warning"],
    ]);
  });
});
