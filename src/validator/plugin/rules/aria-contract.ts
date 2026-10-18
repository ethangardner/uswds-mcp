import { Rule, type RuleDocumentation } from "html-validate";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { partContext, partsOf } from "../parts.js";
import { partSnippet } from "./component-structure.js";

/** Enforces the ARIA attributes component specs declare: required, allowed values, forbidden. */
export class AriaContract extends Rule<UswdsContext> {
  documentation(): RuleDocumentation {
    return {
      description:
        "Each USWDS component part must carry the ARIA attributes its spec declares, with an " +
        "allowed value, and none it forbids. For example, an accordion button needs " +
        'aria-expanded="true" or "false" and aria-controls. Whether an id reference resolves ' +
        "is checked by uswds/idref.",
    };
  }

  setup(): void {
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        for (const match of partsOf(el)) {
          const context = { ...partContext(match), expected: partSnippet(match.part) };
          const cls = `"${match.part.class}"`;
          for (const [attr, rule] of Object.entries(match.part.aria ?? {})) {
            if (rule.elements && !rule.elements.includes(el.tagName)) continue;
            const value = el.getAttributeValue(attr);
            const location = el.getAttribute(attr)?.keyLocation ?? null;
            const why = rule.reason ? ` ${rule.reason}` : "";
            if (rule.forbidden && value !== null) {
              this.report(el, `${cls} must not have ${attr}.${why}`, location, context);
            } else if (rule.required && value === null) {
              const example = rule.idref ? "…" : (rule.values?.[0] ?? "…");
              this.report(el, `${cls} is missing ${attr}="${example}".${why}`, null, context);
            } else if (
              value !== null &&
              !isDynamic(value) &&
              !rule.idref &&
              rule.values &&
              !rule.values.includes(value)
            ) {
              const options = rule.values.map((v) => `${attr}="${v}"`).join(" or ");
              this.report(el, `${cls} has ${attr}="${value}"; use ${options}.`, location, context);
            }
          }
        }
      }
    });
  }
}
