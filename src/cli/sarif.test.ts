import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import sarifSchema from "./fixtures/sarif-schema-2.1.0.json" with { type: "json" };
import { runCli } from "../validator/test-helpers/run-cli.js";
import { toSarifLevel } from "./sarif.js";

// The official schema is draft-04 (`id`); ajv 8 reads it once `id` is `$id`.
const { id, ...rest } = sarifSchema as Record<string, unknown>;
const schema = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "$schema"));
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
const validateSarif = ajv.compile({ $id: id, ...schema });

const dir = mkdtempSync(path.join(tmpdir(), "sarif-"));
const at = (f: string) => path.join(dir, f);

beforeAll(async () => {
  await mkdir(at("nested"));
  await writeFile(
    at("bad.html"),
    '<p id="a">x</p>\n<h4 class="usa-alert__header">é <b id="a">y</b></h4>\n',
  );
  await writeFile(at("clean.html"), '<p class="usa-intro">ok</p>\n');
  await writeFile(at("nested/also.html"), '<p class="usa-zzz">x</p>\n');
});
afterAll(() => rm(dir, { recursive: true, force: true }));

/** Run the CLI with --reporter sarif from `dir`, so uris are relative to it. */
async function sarif(argv: string[], stdin?: string) {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const result = await runCli(["--reporter", "sarif", ...argv], { stdin });
    const log = JSON.parse(result.stdout);
    expect(validateSarif(log), JSON.stringify(validateSarif.errors)).toBe(true);
    return { ...result, log };
  } finally {
    process.chdir(cwd);
  }
}

describe("--reporter sarif", () => {
  it.each([
    ["error", "error"],
    ["warning", "warning"],
    ["info", "note"],
  ] as const)("maps %s to %s", (severity, level) => {
    expect(toSarifLevel(severity)).toBe(level);
  });

  it("emits one rule per ruleId, with ruleIndex, helpUri, and positions matching stylish", async () => {
    const { code, log } = await sarif(["bad.html"]);
    const run = log.runs[0];
    const stylish = (await runCli([at("bad.html")])).stdout;

    expect(code).toBe(1);
    expect(log.runs).toHaveLength(1);
    expect(run.tool.driver).toMatchObject({
      name: "uswds-validate",
      properties: { uswdsVersion: "v3.14.0" },
    });
    expect(run.tool.driver.rules.map((r: { id: string }) => r.id)).toEqual([
      "no-dup-id",
      "uswds/class-known",
    ]);
    for (const rule of run.tool.driver.rules) expect(rule.helpUri).toMatch(/^https:\/\//);
    for (const result of run.results) {
      expect(run.tool.driver.rules[result.ruleIndex].id).toBe(result.ruleId);
      const { startLine, startColumn } = result.locations[0].physicalLocation.region;
      expect(stylish).toContain(`bad.html:${startLine}:${startColumn}  `);
    }
    const known = run.results.find((r: { ruleId: string }) => r.ruleId === "uswds/class-known");
    expect(known.locations[0].physicalLocation.artifactLocation).toEqual({
      uri: "bad.html",
      uriBaseId: "%SRCROOT%",
    });
    expect(known.message.text).toContain("Expected: usa-alert__heading");
    expect(known.properties).toMatchObject({ component: "alert" });
  });

  it("puts the column after a non-ASCII character where stylish does", async () => {
    const { log } = await sarif(["bad.html"]);
    const dup = log.runs[0].results.find((r: { ruleId: string }) => r.ruleId === "no-dup-id");

    // `<h4 class="usa-alert__header">é <b id="` is 39 UTF-16 code units; the id value starts at 40.
    expect(dup.locations[0].physicalLocation.region).toMatchObject({
      startLine: 2,
      startColumn: 40,
    });
  });

  it("gives a clean file a valid log with no results and exit 0", async () => {
    const { code, log } = await sarif(["clean.html"]);

    expect(code).toBe(0);
    expect(log.runs[0].results).toEqual([]);
  });

  it("is byte-identical across runs over a glob, with / separators", async () => {
    const [a, b] = [await sarif(["**/*.html"]), await sarif(["**/*.html"])];

    expect(a.stdout).toBe(b.stdout);
    const uris = a.log.runs[0].results.map(
      (r: { locations: { physicalLocation: { artifactLocation: { uri: string } } }[] }) =>
        r.locations[0].physicalLocation.artifactLocation.uri,
    );
    expect(uris).toContain("nested/also.html");
  });

  it("uses uri stdin for stdin input", async () => {
    const { log } = await sarif(["-"], '<p class="usa-zzz">x</p>');

    expect(log.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe("stdin");
  });
});
