import { HtmlValidate, StaticConfigLoader, type Message as HvMessage } from "html-validate";
import { uswdsPlugin } from "./plugin/index.js";
import type { Message, Report, Severity } from "./report.js";

export type { Message, Report, Severity } from "./report.js";

/** USWDS ref the validator checks against. #39 replaces this with the loaded data's ref. */
export const USWDS_VERSION = "v3.14.0";

export interface ValidateOptions {
  format?: "html";
  /**
   * `true` (default): the source is a snippet that sits inside a page, such as one component.
   * No doctype or `<html>` is expected. `false`: the source is a whole document and must start
   * with a doctype (`missing-doctype`). Either way, html-validate doesn't check the permitted
   * parent of root-level elements, so a bare `<li>` passes the built-ins.
   */
  fragment?: boolean;
}

const validators = new Map<boolean, HtmlValidate>();

function validatorFor(fragment: boolean): HtmlValidate {
  let hv = validators.get(fragment);
  if (!hv) {
    hv = new HtmlValidate(
      new StaticConfigLoader({
        plugins: [uswdsPlugin],
        extends: ["html-validate:recommended", "uswds:recommended"],
        rules: fragment ? {} : { "missing-doctype": "error" },
      }),
    );
    validators.set(fragment, hv);
  }
  return hv;
}

/** Line and column (both 1-based) of `offset` in `source`. */
function positionAt(source: string, offset: number): { line: number; column: number } {
  const before = source.slice(0, offset);
  const lastBreak = before.lastIndexOf("\n");
  return { line: before.split("\n").length, column: offset - lastBreak };
}

function toMessage(source: string, m: HvMessage): Message {
  const end = positionAt(source, m.offset + m.size);
  return {
    ruleId: m.ruleId,
    severity: m.severity === 2 ? "error" : "warning",
    message: m.message,
    line: m.line,
    column: m.column,
    endLine: end.line,
    endColumn: end.column,
    ...(m.selector ? { selector: m.selector } : {}),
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
 * Pure and deterministic: no file system or network access, and the same source and options
 * always produce byte-identical JSON. Messages are sorted by line, column, ruleId, then message.
 *
 * @param source - The markup to check.
 * @param options - Input format and whether `source` is a fragment (default) or whole document.
 * @returns A report; `valid` is false when any message is an error.
 */
export async function validate(source: string, options: ValidateOptions = {}): Promise<Report> {
  const { fragment = true } = options;
  const report = await validatorFor(fragment).validateString(source, "inline.html");
  const messages = (report.results[0]?.messages ?? [])
    .map((m) => toMessage(source, m))
    .sort(compareMessages);
  const errors = countBy(messages, "error");
  return {
    valid: errors === 0,
    uswdsVersion: USWDS_VERSION,
    format: "html",
    summary: { errors, warnings: countBy(messages, "warning"), info: countBy(messages, "info") },
    messages,
  };
}
