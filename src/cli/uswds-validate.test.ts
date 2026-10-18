import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { writeFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { main, type Io } from "./uswds-validate.js";
import { validate as realValidate } from "../validator/index.js";
import { ReportSchema } from "../validator/report.js";

// Created at load time: the it.each tables below build paths during test collection.
const dir = mkdtempSync(path.join(tmpdir(), "uswds-validate-"));

beforeAll(async () => {
  await mkdir(path.join(dir, "nested"));
  await writeFile(path.join(dir, "clean.html"), '<p class="usa-intro">ok</p>\n');
  await writeFile(path.join(dir, "bad.html"), '<p id="a">x</p>\n<p id="a">y</p>\n');
  await writeFile(path.join(dir, "nested", "b.html"), "<p>b</p>\n");
  await writeFile(path.join(dir, "nested", "a.html"), "<p>a</p>\n");
  await mkdir(path.join(dir, "pages"));
  await writeFile(path.join(dir, "pages", "[slug].htm"), '<p id="a">x</p><p id="a">y</p>');
  await mkdir(path.join(dir, "(group)"));
  await writeFile(path.join(dir, "(group)", "page.htm"), '<p id="a">x</p><p id="a">y</p>');
  await writeFile(
    path.join(dir, "thing.ts"),
    'import { html } from "lit";\nexport const t = html`<p class="usa-zzz">x</p>`;\n',
  );
  await writeFile(
    path.join(dir, "doc.html"),
    '<!doctype html><html lang="en"><head><title>T</title></head><body></body></html>\n',
  );
});

afterAll(() => rm(dir, { recursive: true, force: true }));

/** Run the CLI in-process and capture its streams. */
async function run(
  argv: string[],
  { stdin = "" as string | Buffer[], validate = realValidate } = {},
) {
  let stdout = "";
  let stderr = "";
  const io: Io = {
    stdin: Readable.from(typeof stdin === "string" ? [stdin] : stdin),
    stdout: { write: (s: string) => void (stdout += s), isTTY: false },
    stderr: { write: (s: string) => void (stderr += s) },
    env: {},
  };
  const code = await main(argv, io, validate);
  return { code, stdout, stderr };
}

const at = (file: string) => path.join(dir, file);

/** A validate() stand-in that reports one warning per call. */
const oneWarning: typeof realValidate = async (source, options) => {
  const report = await realValidate(source, options);
  const warning = {
    ruleId: "test/warn",
    severity: "warning" as const,
    message: "w",
    line: 1,
    column: 1,
  };
  return { ...report, summary: { ...report.summary, warnings: 1 }, messages: [warning] };
};

describe("uswds-validate", () => {
  it.each([
    { name: "clean file", argv: [at("clean.html")], code: 0 },
    { name: "file with an error", argv: [at("bad.html")], code: 1 },
    { name: "missing file", argv: [at("nope.html")], code: 2 },
    { name: "unknown flag", argv: ["--bogus", at("clean.html")], code: 2 },
    { name: "glob matching nothing", argv: [at("*.nothing")], code: 2 },
    { name: "bad --max-warnings", argv: ["--max-warnings", "x", at("clean.html")], code: 2 },
  ])("exits $code for $name", async ({ argv, code }) => {
    expect((await run(argv)).code).toBe(code);
  });

  it.each([
    { maxWarnings: "0", code: 1 },
    { maxWarnings: "1", code: 0 },
  ])("exits $code with one warning and --max-warnings $maxWarnings", async (c) => {
    const result = await run(["--max-warnings", c.maxWarnings, at("clean.html")], {
      validate: oneWarning,
    });
    expect(result.code).toBe(c.code);
  });

  it("prints stylish output with path, position, severity, message, and rule", async () => {
    const { stdout } = await run([at("bad.html")]);

    expect(stdout).toContain(`${at("bad.html")}:2:8  error  Duplicate ID "a"  no-dup-id`);
    expect(stdout).toContain("1 problem (1 error, 0 warnings)");
    expect(stdout).not.toContain("\u001b[");
  });

  it.each([[[]], [["-"]]])("reads stdin when given %j", async (argv) => {
    const { code, stdout } = await run([...argv, "--reporter", "json"], {
      stdin: '<p id="a"></p><p id="a"></p>',
    });

    expect(code).toBe(1);
    expect(JSON.parse(stdout)).toEqual([
      expect.objectContaining({ file: "-", report: expect.objectContaining({ valid: false }) }),
    ]);
  });

  it.each([
    { name: "bracketed", file: "pages/[slug].htm" },
    { name: "parenthesised", file: "(group)/page.htm" },
  ])("treats an existing $name path as a literal file", async ({ file }) => {
    const { code, stdout } = await run([at(file)]);

    expect(code).toBe(1);
    expect(stdout).toContain(`${at(file)}:1:`);
  });

  it("decodes a multi-byte character split across stdin chunks once", async () => {
    const bytes = Buffer.from('<p id="é">é</p><p id="é"></p>');
    const split = bytes.indexOf(0xc3) + 1;
    const { stdout } = await run(["--reporter", "json"], {
      stdin: [bytes.subarray(0, split), bytes.subarray(split)],
    });

    expect(stdout).toContain('Duplicate ID \\"é\\"');
  });

  it("emits JSON whose reports match ReportSchema, sorted by path", async () => {
    const { stdout } = await run(["--reporter", "json", path.join(dir, "**/*.html")]);
    const results = JSON.parse(stdout) as Array<{ file: string; report: unknown }>;

    expect(results.map((r) => path.relative(dir, r.file))).toEqual([
      "bad.html",
      "clean.html",
      "doc.html",
      path.join("nested", "a.html"),
      path.join("nested", "b.html"),
    ]);
    for (const r of results) ReportSchema.parse(r.report);
  });

  it.each([
    { name: "a file containing <html> as a document", argv: [], fragment: false },
    { name: "--fragment as a fragment", argv: ["--fragment"], fragment: true },
  ])("treats $name", async ({ argv, fragment }) => {
    const seen: boolean[] = [];
    await run([...argv, at("doc.html")], {
      validate: (s, o) => (seen.push(o?.fragment ?? true), realValidate(s, o)),
    });
    expect(seen).toEqual([fragment]);
  });

  it.each([[["--format", "lit"]], [[]]])(
    "validates a Lit file end to end with %j",
    async (flags) => {
      const { code, stdout } = await run([...flags, at("thing.ts")]);

      expect(code).toBe(1);
      expect(stdout).toContain(`${at("thing.ts")}:2:33  error  "usa-zzz" is not a USWDS class.`);
    },
  );

  it("keeps validating the remaining files when one Lit file cannot be parsed", async () => {
    await writeFile(at("broken.ts"), "export const = ;\n}}}{{{ <<<\n");
    const { code, stdout } = await run(["--format", "lit", at("thing.ts"), at("broken.ts")]);

    expect(code).toBe(1);
    expect(stdout).toContain(`${at("broken.ts")}:`);
    expect(stdout).toContain(`${at("thing.ts")}:2:33`);
  });

  it.each([["--help"], ["--version"]])("prints %s and exits 0", async (flag) => {
    const { code, stdout } = await run([flag]);

    expect(code).toBe(0);
    expect(stdout.length).toBeGreaterThan(0);
  });
});
