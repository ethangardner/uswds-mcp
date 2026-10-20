import {
  Rule,
  type HtmlElement,
  type HtmlElementLike,
  type RuleDocumentation,
} from "html-validate";
import type { UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";
import { partContext, partsOf } from "../parts.js";

/**
 * html-validate's implicit-role callbacks read attributes as strings (`HtmlElementLike`), while
 * `HtmlElement.getAttribute` returns an Attribute object, so adapt rather than pass the element.
 */
function asElementLike(el: HtmlElement): HtmlElementLike {
  return {
    closest: (selectors) => el.closest(selectors) && asElementLike(el.closest(selectors)!),
    getAttribute: (name) => el.getAttributeValue(name),
    hasAttribute: (name) => el.hasAttribute(name),
  };
}

/**
 * The role ARIA applies: the first token of the `role` value, lowercased. Later tokens are
 * fallbacks for user agents that don't recognize the first. Blank values have no role.
 */
function effectiveRole(value: string | null): string | null {
  return value?.trim().split(/\s+/)[0]?.toLowerCase() || null;
}

const quoteList = (roles: string[]) => {
  const quoted = roles.map((r) => `role="${r}"`);
  return quoted.length < 3
    ? quoted.join(" or ")
    : `${quoted.slice(0, -1).join(", ")}, or ${quoted.at(-1)}`;
};

/**
 * Enforces roles from component specs. A required role must be present, a forbidden or
 * disallowed one must not. An explicit role on a part whose element has native semantics
 * (a `<button>`, a heading) is a warning: it overrides what USWDS markup relies on. A role equal
 * to the native one is left to html-validate's `no-redundant-role`.
 */
export class RoleContract extends Rule<UswdsContext> {
  documentation(): RuleDocumentation {
    return {
      description:
        "Component parts must use the roles their spec requires or allows, and none it forbids. " +
        "An explicit role that overrides a part's native element semantics, such as " +
        'role="link" on an accordion <button>, is a warning.',
    };
  }

  setup(): void {
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        for (const match of partsOf(el)) {
          const spec = match.part.role ?? {};
          const raw = el.getAttributeValue("role");
          if (raw !== null && isDynamic(raw)) continue;
          const role = effectiveRole(raw);
          const context = partContext(match);
          const cls = `"${match.part.class}"`;
          const location = el.getAttribute("role")?.valueLocation ?? null;

          if (spec.required && role !== spec.required) {
            this.report(el, `${cls} must have role="${spec.required}".`, location, context);
          } else if (role !== null && spec.forbidden?.includes(role)) {
            this.report(el, `${cls} must not have role="${role}".`, location, context);
          } else if (role !== null && spec.allowed && !spec.allowed.includes(role)) {
            this.report(
              el,
              `${cls} has role="${role}"; use ${quoteList(spec.allowed)}.`,
              location,
              context,
            );
          } else if (role !== null && !spec.required && !spec.allowed) {
            const native = el.meta?.aria.implicitRole(asElementLike(el));
            if (!native || native === "generic" || native === role) continue;
            this.report(
              el,
              `${cls} has role="${role}", which overrides the native <${el.tagName}> semantics USWDS relies on.`,
              location,
              { ...context, severity: "warning" },
            );
          }
        }
      }
    });
  }
}
