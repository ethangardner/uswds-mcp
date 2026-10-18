import { Rule, type RuleDocumentation } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { componentForBlock, type UswdsContext } from "../context.js";
import { classTokens } from "./bem-structure.js";

/**
 * Warns on classes USWDS JavaScript creates at runtime (combo box list, date picker calendar,
 * modal wrapper, state classes like `usa-combo-box--pristine`). A warning, not an error: a
 * pasted DOM snapshot can be intentional, but agents should write source markup.
 */
export class JsGeneratedMarkup extends Rule<UswdsContext, { ref?: string }> {
  documentation(): RuleDocumentation {
    return {
      description:
        "Don't hand-write markup that USWDS JavaScript builds. Write the component's source " +
        "markup (shown in `expected`) and include USWDS JavaScript; it generates the rest. The " +
        "list of generated classes is derived from each package's JavaScript, minus every class " +
        "USWDS's own templates author.",
    };
  }

  setup(): void {
    const { classes, examples } = loadReferenceData(this.options.ref).jsGenerated;
    this.on("dom:ready", ({ document }) => {
      for (const el of document.querySelectorAll("[class]")) {
        for (const { item, location } of classTokens(el)) {
          // Own-property check: `classes` is a plain object, so `constructor` etc. would otherwise resolve.
          if (!Object.hasOwn(classes, item)) continue;
          const generated = classes[item];
          this.report(
            el,
            `"${item}" is created by USWDS JavaScript (${generated.package}). Write the source markup in \`expected\` and let USWDS JavaScript build the rest.`,
            location,
            {
              ...componentForBlock(generated.package),
              severity: "warning",
              source: generated.source,
              expected: examples[generated.package],
            },
          );
        }
      }
    });
  }
}
