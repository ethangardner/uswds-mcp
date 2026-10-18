import { Rule, type RuleDocumentation } from "html-validate";
import type { UswdsContext } from "../context.js";

/**
 * Notes, as info, each custom element the validator skipped. Its internals (shadow DOM, the
 * markup it renders) aren't checked, so a clean report doesn't vouch for them.
 */
export class UnverifiedComponent extends Rule<UswdsContext> {
  documentation(): RuleDocumentation {
    return {
      description:
        "Custom elements (tag names with a hyphen) are skipped: the markup they render isn't " +
        "validated. <usa-*> elements are USWDS web components (uswds-elements), which are out " +
        "of scope; validate their rendered markup separately. Reported as info.",
    };
  }

  setup(): void {
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("*")) {
        if (!el.tagName.includes("-")) continue;
        const message = el.tagName.startsWith("usa-")
          ? `<${el.tagName}> is a USWDS web component; USWDS web components (uswds-elements) are out of scope for this validator. Validate the markup it renders separately.`
          : `<${el.tagName}> is a custom element; the markup it renders isn't validated.`;
        this.report(el, message, el.location, { severity: "info" });
      }
    });
  }
}
