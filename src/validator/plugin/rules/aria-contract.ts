import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { partContext, partsOf, type PartMatch } from "../parts.js";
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
        for (const match of partsOf(el)) this.checkPart(el, match);
      }
    });
  }

  /**
   * Checks one part's ARIA rules. Presence is `hasAttribute`, because `getAttributeValue` is null
   * for a valueless attribute (`<button aria-expanded>`), which is present but has no value.
   * An id reference with a blank value counts as missing: the USWDS JavaScript can't resolve it.
   * Parts on the wrong element are skipped; component-structure reports the tag and these rules
   * would only add noise.
   */
  private checkPart(el: HtmlElement, match: PartMatch) {
    if (!match.part.element.includes(el.tagName)) return;
    const context = { ...partContext(match), expected: partSnippet(match.part) };
    const cls = `"${match.part.class}"`;
    for (const [attr, rule] of Object.entries(match.part.aria ?? {})) {
      if (rule.elements && !rule.elements.includes(el.tagName)) continue;
      const present = el.hasAttribute(attr);
      const value = el.getAttributeValue(attr) ?? "";
      const location = el.getAttribute(attr)?.keyLocation ?? null;
      const why = rule.reason ? ` ${rule.reason}` : "";
      if (rule.forbidden && present) {
        this.report(el, `${cls} must not have ${attr}.${why}`, location, context);
      } else if (rule.required && (!present || (rule.idref && value.trim() === ""))) {
        const example = rule.idref ? "…" : (rule.values?.[0] ?? "…");
        this.report(el, `${cls} is missing ${attr}="${example}".${why}`, null, context);
      } else if (present && !isDynamic(value) && !rule.idref && rule.values) {
        if (rule.values.includes(value)) continue;
        const options = rule.values.map((v) => `${attr}="${v}"`).join(" or ");
        this.report(el, `${cls} has ${attr}="${value}"; use ${options}.`, location, context);
      }
    }
  }
}
