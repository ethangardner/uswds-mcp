import type { RuleConfig } from "html-validate";
import { validateWithRules } from "../index.js";
import type { Report } from "../report.js";

/** Validate a fragment with rule overrides on top of `uswds:recommended`, e.g. rule options. */
export function validateWith(source: string, rules: RuleConfig): Promise<Report> {
  return validateWithRules(source, { fragment: true, rules });
}
