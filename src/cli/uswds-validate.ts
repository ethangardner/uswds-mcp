#!/usr/bin/env node
import fs from "node:fs/promises";
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { glob, hasMagic } from "glob";
import { validate as defaultValidate } from "../validator/index.js";
import type { Message, Report } from "../validator/report.js";

/** The streams and environment the CLI runs against, injectable for tests. */
export interface Io {
  stdin: AsyncIterable<string | Buffer>;
  stdout: { write(s: string): unknown; isTTY?: boolean };
  stderr: { write(s: string): unknown };
  env: Record<string, string | undefined>;
}

const STDIN = "-";

const HELP = `Usage: uswds-validate [options] [files or globs...]

Checks markup against USWDS. With no files, or with "-", reads stdin.

Options:
  --format auto|html|lit    Input format (default: auto). auto: .html/.htm is html; .ts/.js/.mjs
                            is lit (its Lit html templates); stdin is sniffed, and an info
                            message says when the format was assumed
  --fragment, --no-fragment Treat input as a snippet or a whole document
                            (default: a document if it contains "<html")
  --reporter stylish|json|sarif
                            Output format (default: stylish). sarif is SARIF 2.1.0, for GitHub
                            code scanning
  --uswds-version <ref>     USWDS version to validate against, e.g. v3.13.0 (default: the
                            newest version with committed data)
  --max-warnings <n>        Exit 1 when there are more than n warnings
  --help                    Show this help
  --version                 Show the version

Custom elements (<usa-*>, <my-widget>) are skipped with an info message: their rendered
markup isn't validated.

Exit codes: 0 no errors, 1 errors or too many warnings, 2 usage or I/O error.
`;

class UsageError extends Error {}

function parse(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    allowNegative: true,
    options: {
      format: { type: "string", default: "auto" },
      fragment: { type: "boolean" },
      reporter: { type: "string", default: "stylish" },
      "max-warnings": { type: "string" },
      "uswds-version": { type: "string" },
      help: { type: "boolean" },
      version: { type: "boolean" },
    },
  });
  if (!["auto", "html", "lit"].includes(values.format)) {
    throw new UsageError(`--format must be auto, html, or lit, got "${values.format}"`);
  }
  if (!["stylish", "json", "sarif"].includes(values.reporter)) {
    throw new UsageError(`--reporter must be stylish, json, or sarif, got "${values.reporter}"`);
  }
  const maxWarnings = values["max-warnings"];
  if (maxWarnings !== undefined && !/^\d+$/.test(maxWarnings)) {
    throw new UsageError(`--max-warnings must be a non-negative integer, got "${maxWarnings}"`);
  }
  return {
    ...values,
    maxWarnings: maxWarnings === undefined ? Infinity : Number(maxWarnings),
    inputs: positionals.length ? positionals : [STDIN],
  };
}

/** Whether `input` names an existing file, so it is used literally even if it contains glob characters. */
async function isExistingFile(input: string): Promise<boolean> {
  const stat = await fs.stat(input).catch(() => undefined);
  return stat?.isFile() ?? false;
}

/**
 * Expand globs to a sorted, de-duplicated file list. Paths without glob characters pass through
 * unchecked; paths with them (`pages/[slug].html`) are literal when they exist on disk and
 * globs otherwise.
 */
async function expandInputs(inputs: string[]): Promise<string[]> {
  const files = new Set<string>();
  for (const input of inputs) {
    if (input === STDIN || !hasMagic(input) || (await isExistingFile(input))) {
      files.add(input);
      continue;
    }
    const matches = await glob(input, { nodir: true });
    if (!matches.length) throw new UsageError(`No files match "${input}"`);
    matches.forEach((m) => files.add(m));
  }
  return [...files].sort();
}

/** Read a stream to a string, decoding once at the end so multi-byte characters split across chunks survive. */
async function readAll(stream: AsyncIterable<string | Buffer>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function stylish(results: Array<{ file: string; report: Report }>, color: boolean): string {
  const paint = (code: number, s: string) => (color ? `\u001b[${code}m${s}\u001b[0m` : s);
  const severity = (m: Message) =>
    paint(m.severity === "error" ? 31 : m.severity === "warning" ? 33 : 36, m.severity);
  const lines = results.flatMap(({ file, report }) =>
    report.messages.map(
      (m) => `${file}:${m.line}:${m.column}  ${severity(m)}  ${m.message}  ${paint(2, m.ruleId)}`,
    ),
  );
  const errors = results.reduce((n, r) => n + r.report.summary.errors, 0);
  const warnings = results.reduce((n, r) => n + r.report.summary.warnings, 0);
  const total = errors + warnings;
  if (total === 0) return lines.length ? lines.join("\n") + "\n" : "";
  const summary = `${total} problem${total === 1 ? "" : "s"} (${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"})`;
  return [...lines, "", paint(errors ? 31 : 33, summary)].join("\n") + "\n";
}

/** Render results in the chosen reporter's format. */
async function render(
  reporter: string,
  results: Array<{ file: string; report: Report }>,
  color: boolean,
) {
  if (reporter === "stylish") return stylish(results, color);
  if (reporter === "json") return JSON.stringify(results, null, 2) + "\n";
  const { toSarif } = await import("./sarif.js");
  const uswdsVersion = results[0]?.report.uswdsVersion ?? "";
  return (
    JSON.stringify(await toSarif(results, { version: packageVersion(), uswdsVersion }), null, 2) +
    "\n"
  );
}

function packageVersion(): string {
  const pkg = new URL("../../package.json", import.meta.url);
  return JSON.parse(readFileSync(pkg, "utf8")).version;
}

/**
 * Run the CLI.
 *
 * @param argv - Arguments after the executable and script, e.g. `process.argv.slice(2)`.
 * @param io - Streams and environment; color is used only when stdout is a TTY and `NO_COLOR`
 *   is unset.
 * @param validate - The validator to run; tests substitute one to exercise warning handling.
 * @returns The exit code: 0 clean, 1 errors or warnings over `--max-warnings`, 2 usage or I/O
 *   error (reported on stderr).
 */
export async function main(
  argv: string[],
  io: Io,
  validate: typeof defaultValidate = defaultValidate,
): Promise<number> {
  try {
    const args = parse(argv);
    if (args.help || args.version) {
      io.stdout.write(args.help ? HELP : `${packageVersion()}\n`);
      return 0;
    }

    const results = [];
    for (const file of await expandInputs(args.inputs)) {
      const source = file === STDIN ? await readAll(io.stdin) : await fs.readFile(file, "utf8");
      const fragment = args.fragment ?? !/<html[\s>]/i.test(source);
      const format = args.format as "auto" | "html" | "lit";
      const filename = file === STDIN ? undefined : file;
      const uswdsVersion = args["uswds-version"];
      results.push({
        file,
        report: await validate(source, { format, fragment, filename, uswdsVersion }),
      });
    }

    const color = Boolean(io.stdout.isTTY) && io.env.NO_COLOR === undefined;
    io.stdout.write(await render(args.reporter, results, color));
    const warnings = results.reduce((n, r) => n + r.report.summary.warnings, 0);
    return results.some((r) => !r.report.valid) || warnings > args.maxWarnings ? 1 : 0;
  } catch (err) {
    io.stderr.write(`uswds-validate: ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
}

// Resolve symlinks so this also runs when invoked through npm's bin link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2), { ...process, env: process.env }).then((code) => {
    process.exitCode = code;
  });
}
