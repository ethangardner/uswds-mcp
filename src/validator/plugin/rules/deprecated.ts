import { Rule, type RuleDocumentation, type Source } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { loadDeprecations, type Deprecation } from "../../specs/deprecations.js";
import { loadSpecs } from "../../specs/index.js";
import { componentForBlock, type UswdsContext } from "../context.js";
import { classTokens } from "./bem-structure.js";

const NO_REPLACEMENT = " USWDS names no replacement.";

/**
 * Warns on deprecated USWDS classes and attributes (curated in `specs/deprecated.json`, each
 * cited), and notes, as info, components whose lifecycle status is "use with caution".
 */
export class Deprecated extends Rule<UswdsContext, { ref?: string }> {
  documentation(): RuleDocumentation {
    return {
      description:
        "Don't use classes or attributes USWDS has deprecated; the message gives the " +
        'replacement when there is one. Components USWDS marks "use with caution" get an ' +
        "info message linking their guidance.",
    };
  }

  setup(): void {
    const entries = loadDeprecations();
    const byClass = new Map(entries.filter((d) => d.class).map((d) => [d.class!, d]));
    const attributes = entries.filter((d) => d.attribute);
    // Root class of each "use with caution" package's spec, e.g. usa-masked for input mask.
    const { lifecycle } = loadReferenceData(this.options.ref);
    const caution = new Map(
      loadSpecs()
        .filter((s) => lifecycle[s.package]?.status_minor === "use with caution")
        .map((s) => [Object.values(s.parts)[0].class, s]),
    );

    this.on("dom:ready", ({ document, source }) => {
      this.reportAttributes(source, attributes);
      for (const el of document.querySelectorAll("*")) {
        for (const { item, location } of classTokens(el)) {
          const d = byClass.get(item);
          if (d) {
            const message = `"${item}" is deprecated since USWDS ${d.since}.${d.replacement ? ` Instead: ${d.replacement}` : NO_REPLACEMENT}`;
            this.report(el, message, location, {
              ...componentForBlock(item.split(/__|--/)[0]),
              severity: "warning",
              expected: d.replacement,
              source: d.source,
            });
          }
          const spec = caution.get(item);
          if (spec) {
            const { name, url } = lifecycle[spec.package];
            this.report(
              el,
              `USWDS marks ${name} "use with caution" (lifecycle status). Read its guidance before using it: ${url}`,
              location,
              {
                severity: "info",
                component: spec.component,
                docsUrl: url,
                source: "uswds-site/_data/lifecycle-status.yml",
              },
            );
          }
        }
      }
    });
  }

  /**
   * html-validate doesn't parse SVG children, so `<use xlink:href>` never reaches the DOM or
   * attribute events. Scan the source text instead, and map offsets the way html-validate does
   * (a Lit template's Source starts at its line and column in the file).
   */
  private reportAttributes(source: Source, attributes: Deprecation[]): void {
    for (const d of attributes) {
      const pattern = new RegExp(
        `(?<=[\\s<][a-z][^<>]*?\\s)${d.attribute!.replace(/[.:]/g, "\\$&")}(?=\\s*=)`,
        "g",
      );
      for (const m of source.data.matchAll(pattern)) {
        const before = source.data.slice(0, m.index);
        const lines = before.split("\n");
        const line = source.line + lines.length - 1;
        const column = lines.length === 1 ? source.column + m.index : lines.at(-1)!.length + 1;
        const location = {
          filename: source.filename,
          offset: source.offset + m.index,
          line,
          column,
          size: m[0].length,
        };
        this.report(
          null,
          `${d.attribute} is deprecated since USWDS ${d.since}.${d.replacement ? ` Use ${d.replacement}.` : NO_REPLACEMENT}`,
          location,
          {
            severity: "warning",
            expected: d.replacement,
            source: d.source,
          },
        );
      }
    }
  }
}
