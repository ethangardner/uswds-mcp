import docs from "./docs.json" with { type: "json" };
import type { Severity } from "../report.js";

/**
 * Context every `uswds/*` rule attaches to a report. `validate()` copies these fields onto the
 * Message, so rules fill in the report contract without knowing about it.
 */
export interface UswdsContext {
  component?: string;
  part?: string;
  expected?: string;
  docsUrl?: string;
  source?: string;
  /**
   * Overrides the rule's configured severity in `validate()` output. html-validate has one
   * severity per rule, so this is how a rule reports a warning or info alongside errors. The
   * stock html-validate CLI ignores it.
   */
  severity?: Severity;
}

const DOCS_BASE = "https://designsystem.digital.gov/components/";

/**
 * The uswds-site component that documents a BEM block, keyed by block (not package) name. Most slugs are
 * the package name without `usa-`; the exceptions (`usa-radio` → `radio-buttons`, `usa-nav` →
 * `header`, …) are why this is a lookup, not a string transform.
 */
const COMPONENT_SLUGS: Record<string, string> = docs;

/** The component slug and docs URL for a `usa-*` block, when uswds-site documents it. */
export function componentForBlock(block: string): { component: string; docsUrl: string } | null {
  const component = COMPONENT_SLUGS[block];
  return component ? { component, docsUrl: `${DOCS_BASE}${component}/` } : null;
}

/** The BEM block of a `usa-*` class: `usa-card__media--exdent` → `usa-card`. */
export const blockOf = (cls: string) => cls.split(/__|--/)[0];
