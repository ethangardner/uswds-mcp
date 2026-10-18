import {
  HtmlValidate,
  StaticConfigLoader,
  type Message as HvMessage,
  type RuleConfig,
} from "html-validate";
import { uswdsPlugin } from "./plugin/index.js";
import type { UswdsContext } from "./plugin/context.js";
import { loadReferenceData } from "./data.js";
import { detectFormat } from "./frontends/detect.js";
import type { Format, Message, Report, Severity } from "./report.js";

export type { Format, Message, Report, Severity } from "./report.js";
export { getAnatomy, anatomyIndex, type AnatomyBundle } from "./anatomy.js";

export interface ValidateOptions {
  /**
   * `"html"` (default): markup. `"lit"`: a JS/TS file whose Lit `html` templates are each
   * validated as a fragment, with positions in the file. Expressions are dynamic values that no
   * rule errors on. `"auto"`: by `filename` extension, else by content; see `detectFormat`.
   */
  format?: Format | "auto";
  /** The input's path, used by `format: "auto"` to pick a frontend by extension. */
  filename?: string;
  /**
   * USWDS version to validate against, e.g. "v3.13.0". Defaults to the newest committed ref, so
   * results don't depend on the local uswds clone.
   * @throws If no reference data is committed for it; the message lists the available refs.
   */
  uswdsVersion?: string;
  /**
   * `true` (default): the source is a snippet that sits inside a page, such as one component.
   * No doctype or `<html>` is expected. `false`: the source is a whole document and must start
   * with a doctype (`missing-doctype`). Either way, html-validate doesn't check the permitted
   * parent of root-level elements, so a bare `<li>` passes the built-ins.
   */
  fragment?: boolean;
}

/** Lit writes `attr=${x}` without quotes; the placeholder value would trip attr-quotes. */
const LIT_RULES: RuleConfig = { "attr-quotes": "off" };

/** Rule settings for whole documents (`fragment: false`); fragments use the preset as is. */
const DOCUMENT_RULES: RuleConfig = {
  "missing-doctype": "error",
  "uswds/bem-structure": ["error", { fragment: false }],
  "uswds/component-structure": ["error", { fragment: false }],
  "uswds/idref": ["error", { fragment: false }],
  "uswds/landmark-semantics": ["error", { fragment: false }],
};

const validators = new Map<string, HtmlValidate>();

/** Rules that read per-ref reference data and take a `ref` option. */
const DATA_RULES = [
  "uswds/class-known",
  "uswds/bem-structure",
  "uswds/js-generated-markup",
  "uswds/deprecated",
];

/** Add `ref` to each data rule's options, keeping its severity and other options. */
function withRef(rules: RuleConfig, ref: string): RuleConfig {
  const preset = uswdsPlugin.configs!.recommended!.rules as RuleConfig;
  const pinned = DATA_RULES.map((name) => {
    const setting = rules[name] ?? preset[name];
    const [severity, options] = Array.isArray(setting) ? setting : [setting, {}];
    return [name, [severity, { ...(options as object), ref }]];
  });
  return { ...rules, ...Object.fromEntries(pinned) };
}

function validatorFor(fragment: boolean, overrides: RuleConfig, ref: string): HtmlValidate {
  const rules = withRef({ ...(fragment ? {} : DOCUMENT_RULES), ...overrides }, ref);
  const key = JSON.stringify([fragment, rules]);
  let hv = validators.get(key);
  if (!hv) {
    hv = new HtmlValidate(
      new StaticConfigLoader({
        plugins: [uswdsPlugin],
        extends: ["html-validate:recommended", "uswds:recommended"],
        rules,
      }),
    );
    validators.set(key, hv);
  }
  return hv;
}

const CONTEXT_FIELDS = ["component", "part", "expected", "docsUrl", "source"] as const;

/** Line and column (both 1-based) of `offset` in `source`. */
function positionAt(source: string, offset: number): { line: number; column: number } {
  const before = source.slice(0, offset);
  const lastBreak = before.lastIndexOf("\n");
  return { line: before.split("\n").length, column: offset - lastBreak };
}

function toMessage(source: string, m: HvMessage): Message {
  const end = positionAt(source, m.offset + m.size);
  const context: UswdsContext = m.ruleId.startsWith("uswds/") ? (m.context ?? {}) : {};
  const extras = CONTEXT_FIELDS.filter((k) => context[k] !== undefined).map((k) => [k, context[k]]);
  return {
    ruleId: m.ruleId,
    severity: context.severity ?? (m.severity === 2 ? "error" : "warning"),
    message: m.message,
    line: m.line,
    column: m.column,
    endLine: end.line,
    endColumn: end.column,
    ...(m.selector ? { selector: m.selector } : {}),
    ...Object.fromEntries(extras),
  };
}

/**
 * Compares two strings by UTF-16 code unit so ordering never depends on the host locale.
 * @returns A negative, zero, or positive number, like a sort comparator.
 */
function compareCodeUnits(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Sort comparator for report messages: position first, then ruleId and message as
 * locale-independent tie-breaks so output is byte-identical across environments.
 */
export function compareMessages(a: Message, b: Message): number {
  return (
    a.line - b.line ||
    a.column - b.column ||
    compareCodeUnits(a.ruleId, b.ruleId) ||
    compareCodeUnits(a.message, b.message)
  );
}

function countBy(messages: Message[], severity: Severity): number {
  return messages.filter((m) => m.severity === severity).length;
}

/**
 * Validate markup against USWDS.
 *
 * Deterministic: the same source, options, and committed reference data always produce
 * byte-identical JSON. The only I/O is reading committed reference data once per ref. Messages are sorted by line, column, ruleId, then message.
 *
 * @param source - The markup to check.
 * @param options - Input format and whether `source` is a fragment (default) or whole document.
 * @returns A report; `valid` is false when any message is an error.
 */
export async function validate(source: string, options: ValidateOptions = {}): Promise<Report> {
  const { fragment = true, uswdsVersion: ref } = options;
  if (options.format !== "auto") {
    return validateWithRules(source, { format: options.format, fragment, rules: {}, ref });
  }
  const { format, assumed } = detectFormat(source, options.filename);
  const report = await validateWithRules(source, { format, fragment, rules: {}, ref });
  if (!assumed) return report;
  const note: Message = {
    ruleId: "uswds/format",
    severity: "info",
    message: `Couldn't tell the input format; validated it as ${format}. Pass format "html" or "lit" to choose.`,
    line: 1,
    column: 1,
  };
  const messages = [note, ...report.messages].sort(compareMessages);
  return { ...report, messages, summary: { ...report.summary, info: report.summary.info + 1 } };
}

/**
 * {@link validate} with rule overrides layered on `uswds:recommended`.
 *
 * @internal For tests that exercise rule options; not part of the public API.
 */
export async function validateWithRules(
  source: string,
  options: { format?: Format; fragment: boolean; rules: RuleConfig; ref?: string },
): Promise<Report> {
  const { format = "html", fragment, rules } = options;
  // Resolve (and validate) the ref up front, so an unknown version throws before any rule runs.
  const { ref } = loadReferenceData(options.ref);
  let raw: HvMessage[];
  const diagnostics: Message[] = [];
  if (format === "lit") {
    // Imported lazily: it loads @babel/parser, which HTML validation never needs.
    const { litSources, LitParseError } = await import("./frontends/lit.js");
    const hv = validatorFor(true, { ...LIT_RULES, ...rules }, ref);
    try {
      const reports = await Promise.all(
        (await litSources(source, "inline.ts")).map((s) => hv.validateSource(s)),
      );
      raw = reports.flatMap((r) => r.results.flatMap((res) => res.messages));
    } catch (err) {
      if (!(err instanceof LitParseError)) throw err;
      // One unparseable file must not abort a multi-file run, so it becomes a finding.
      raw = [];
      diagnostics.push({
        ruleId: "uswds/lit-parse-error",
        severity: "error",
        message: `Could not parse the file, so its Lit templates were not checked: ${err.message}`,
        line: err.line,
        column: err.column,
      });
    }
  } else {
    const report = await validatorFor(fragment, rules, ref).validateString(source, "inline.html");
    raw = report.results[0]?.messages ?? [];
  }
  const messages = [...raw.map((m) => toMessage(source, m)), ...diagnostics].sort(compareMessages);
  const errors = countBy(messages, "error");
  return {
    valid: errors === 0,
    uswdsVersion: ref,
    format,
    summary: { errors, warnings: countBy(messages, "warning"), info: countBy(messages, "info") },
    messages,
  };
}

const CATALOG = "https://github.com/ethangardner/uswds-mcp/blob/main/docs/validator/rules.md";

/**
 * A rule's description and help URL, for reporters. Built-in rules link html-validate's docs;
 * `uswds/*` rules link their entry in the generated rule catalog (docs/validator/rules.md).
 *
 * @returns null for an unknown rule.
 */
export async function ruleDocumentation(
  ruleId: string,
): Promise<{ description: string; url: string } | null> {
  const doc = await validatorFor(true, {}, loadReferenceData().ref).getContextualDocumentation({
    ruleId,
  });
  if (!doc) return null;
  const anchor = ruleId.replace(/[^a-z0-9-]/g, "");
  return { description: doc.description, url: doc.url ?? `${CATALOG}#${anchor}` };
}
