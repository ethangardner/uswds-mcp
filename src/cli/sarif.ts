import path from "node:path";
import { ruleDocumentation } from "../validator/index.js";
import type { Report, Severity } from "../validator/report.js";

const LEVELS = { error: "error", warning: "warning", info: "note" } as const;

/** SARIF result level for a report severity. */
export const toSarifLevel = (severity: Severity) => LEVELS[severity];

/** First sentence of a rule description, for SARIF's shortDescription. */
const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? text;

/**
 * Render reports as one SARIF 2.1.0 log (one run for the whole invocation), for GitHub code
 * scanning and SARIF viewers. Built by hand: the subset is small and fixed, so a builder
 * dependency would cost more than it saves.
 *
 * Deterministic like the json reporter: no timestamps or `invocations`, rules sorted by id,
 * results by uri, line, column, then ruleId. html-validate and SARIF's default `columnKind`
 * (utf16CodeUnits) are both 1-based, so positions pass through unchanged.
 *
 * @param results - One report per input; `file` is a path, or "-" for stdin.
 * @param tool - Driver version and the USWDS ref the reports were made against.
 */
export async function toSarif(
  results: Array<{ file: string; report: Report }>,
  tool: { version: string; uswdsVersion: string },
) {
  const uri = (file: string) =>
    file === "-"
      ? "stdin"
      : path.relative(process.cwd(), path.resolve(file)).split(path.sep).join("/");
  const flat = results
    .flatMap(({ file, report }) => report.messages.map((m) => ({ uri: uri(file), m })))
    .sort(
      (a, b) =>
        a.uri.localeCompare(b.uri) ||
        a.m.line - b.m.line ||
        a.m.column - b.m.column ||
        a.m.ruleId.localeCompare(b.m.ruleId),
    );
  const ruleIds = [...new Set(flat.map(({ m }) => m.ruleId))].sort();
  const rules = await Promise.all(
    ruleIds.map(async (id) => {
      const doc = await ruleDocumentation(id);
      return {
        id,
        shortDescription: { text: doc ? firstSentence(doc.description) : id },
        ...(doc ? { helpUri: doc.url } : {}),
      };
    }),
  );
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "uswds-validate",
            version: tool.version,
            informationUri: "https://github.com/ethangardner/uswds-mcp",
            rules,
            properties: { uswdsVersion: tool.uswdsVersion },
          },
        },
        results: flat.map(({ uri, m }) => ({
          ruleId: m.ruleId,
          ruleIndex: ruleIds.indexOf(m.ruleId),
          level: toSarifLevel(m.severity),
          message: { text: m.expected ? `${m.message} Expected: ${m.expected}` : m.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri, uriBaseId: "%SRCROOT%" },
                region: {
                  startLine: m.line,
                  startColumn: m.column,
                  ...(m.endLine ? { endLine: m.endLine, endColumn: m.endColumn } : {}),
                },
              },
            },
          ],
          ...(m.component || m.part || m.source
            ? { properties: { component: m.component, part: m.part, source: m.source } }
            : {}),
        })),
      },
    ],
  };
}
