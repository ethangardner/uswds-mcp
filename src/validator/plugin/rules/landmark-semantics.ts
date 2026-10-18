import { Rule, type HtmlElement, type RuleDocumentation } from "html-validate";
import type { UswdsContext } from "../context.js";
import { partContext, partsOf } from "../parts.js";
import { partSnippet } from "./component-structure.js";

interface Options {
  /** Document-order checks (banner before header) only make sense for a whole page. */
  fragment: boolean;
}

const BANNER_GUIDANCE = "uswds-site/_components/banner/guidance/variants/default/usability.md";

const hasName = (el: HtmlElement) =>
  ["aria-label", "aria-labelledby", "title"].some((a) => el.getAttributeValue(a)?.trim());

/**
 * Enforces landmark semantics from spec `landmark` declarations: the landmark element, and an
 * accessible name where required. In a whole document, also warns when the banner doesn't come
 * before the header. Multiple `<main>` and indistinct `<nav>` names are left to html-validate's
 * `no-multiple-main` and `unique-landmark`; a skipnav's missing target, to `uswds/idref`.
 */
export class LandmarkSemantics extends Rule<UswdsContext, Options> {
  constructor(options: Partial<Options>) {
    super({ fragment: true, ...options });
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "USWDS landmark components must use their landmark element (.usa-header on <header>, " +
        ".usa-banner on a <section>, .usa-nav on <nav>, …) and carry an accessible name " +
        "(aria-label, aria-labelledby, or title) where USWDS requires one. In a whole " +
        "document, the banner should come before the header.",
    };
  }

  setup(): void {
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        for (const match of partsOf(el)) {
          const landmark = match.part.landmark;
          if (!landmark) continue;
          const context = { ...partContext(match), expected: partSnippet(match.part) };
          const cls = `"${match.part.class}"`;
          if (el.tagName !== landmark.element) {
            this.report(
              el,
              `${cls} must be a <${landmark.element}> landmark, not a <${el.tagName}>.`,
              null,
              context,
            );
          } else if (landmark.accessibleName === "required" && !hasName(el)) {
            this.report(
              el,
              `${cls} <${landmark.element}> needs an accessible name: add aria-label or aria-labelledby.`,
              null,
              context,
            );
          }
        }
      }

      if (this.options.fragment) return;
      const [banner] = document.querySelectorAll(".usa-banner");
      const [header] = document.querySelectorAll(".usa-header");
      if (banner && header && header.location.offset < banner.location.offset) {
        this.report(
          banner,
          '"usa-banner" should come before the header, at the top of every page.',
          null,
          {
            severity: "warning",
            component: "banner",
            source: BANNER_GUIDANCE,
            docsUrl: "https://designsystem.digital.gov/components/banner/",
          },
        );
      }
    });
  }
}
