import { expect } from "vitest";
import type { Message, Report } from "../report.js";

/** Assert `report` has a `ruleId` message, optionally on `line`; returns the first match. */
export function expectRule(report: Report, ruleId: string, where: { line?: number } = {}): Message {
  const matches = report.messages.filter(
    (m) => m.ruleId === ruleId && (where.line === undefined || m.line === where.line),
  );
  expect(matches, `${ruleId}${where.line ? ` on line ${where.line}` : ""}`).not.toEqual([]);
  return matches[0];
}

/** Assert `report` has no errors (warnings and info are allowed). */
export function expectNoErrors(report: Report): void {
  expect(report.messages.filter((m) => m.severity === "error")).toEqual([]);
}
