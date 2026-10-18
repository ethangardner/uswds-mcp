import { validate } from "../index.js";
import { loadSpecs } from "../specs/index.js";
import { goldenCases, triageErrors } from "../test-helpers/golden.js";
import { specMutationCases } from "../test-helpers/spec-cases.js";
import type { SuiteResults } from "./drift.js";

/**
 * Run the golden and spec-mutation suites against a ref's committed data, as the test suite
 * does, and return pass/fail counts with the failing cases for the drift report. Without a
 * reviewed golden policy for the ref, every error counts as a failure: those are the messages a
 * human has to triage.
 */
export async function runDriftSuites(ref: string): Promise<SuiteResults> {
  const golden: SuiteResults["golden"] = { passed: 0, failed: [] };
  for (const { id, html } of goldenCases(ref)) {
    const { unexpected } = triageErrors(
      id,
      (await validate(html, { uswdsVersion: ref })).messages,
      ref,
    );
    if (!unexpected.length) golden.passed++;
    else
      golden.failed.push({
        id,
        messages: unexpected.map((m) => `${m.ruleId}@${m.line}: ${m.message}`),
      });
  }

  const mutations: SuiteResults["mutations"] = { detected: 0, total: 0, missed: [] };
  for (const spec of loadSpecs()) {
    for (const { id, mutated, ruleId } of specMutationCases(spec.package, ref)) {
      mutations.total++;
      const report = await validate(mutated.html, { uswdsVersion: ref });
      if (report.messages.some((m) => m.ruleId === ruleId && m.line === mutated.line))
        mutations.detected++;
      else mutations.missed.push(`${id}: ${mutated.description} (${ruleId})`);
    }
  }
  return { golden, mutations };
}
