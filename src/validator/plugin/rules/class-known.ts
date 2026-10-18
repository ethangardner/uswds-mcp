import { DOMTokenList, Rule, type AttributeEvent, type RuleDocumentation } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { blockOf, componentForBlock, type UswdsContext } from "../context.js";

interface Options {
  /** What to do with classes that don't start with `usa-`. */
  unknownClasses: "ignore" | "warn";
}

/** Edit distance, for did-you-mean suggestions. */
function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/**
 * The candidate closest to `cls` within `max` edits. Ties prefer the closest length (a
 * substituted character is the likeliest typo: `padding-x-04` → `padding-x-05`), then go
 * alphabetically so output is deterministic.
 */
function suggestWithin(cls: string, candidates: string[], max: number): string | undefined {
  return candidates
    .map((c) => ({ c, d: levenshtein(cls, c) }))
    .filter(({ d }) => d <= max)
    .sort((x, y) => {
      const lengthGap = (c: string) => Math.abs(c.length - cls.length);
      return x.d - y.d || lengthGap(x.c) - lengthGap(y.c) || x.c.localeCompare(y.c);
    })[0]?.c;
}

/** The closest real class: same block first, then anything within distance 2. */
function suggest(cls: string, known: string[]): string | undefined {
  const block = blockOf(cls);
  const sameBlock = known.filter((c) => c !== block && blockOf(c) === block);
  // Allow up to half of the part after the `__`/`--` separator to differ, so "header" → "heading"
  // (3 edits). Counting the separator would let "__title" reach the unrelated "__img".
  const partLength = cls.length - block.length - 2;
  return (
    suggestWithin(cls, sameBlock, Math.ceil(partLength / 2)) ?? suggestWithin(cls, known, 2)
  );
}

/**
 * Responsive and state prefixes USWDS can generate. Theme settings turn some on that the
 * default compiled CSS lacks (`focus:`, `widescreen:`), which is one reason near-miss
 * utilities are only warnings.
 */
const UTILITY_PREFIX =
  /^((mobile|mobile-lg|tablet|tablet-lg|desktop|desktop-lg|widescreen|card|card-lg|hover|focus|active|visited):)+/;

/** Utility families checked for near-misses; any other non-`usa-` class is the project's own. */
const UTILITY_FAMILY =
  /^(margin|padding|bg|text|font|grid|flex|display|border|radius|shadow|width|height|minw|maxw|minh|maxh|measure|line-height)-/;

/** Reports `usa-*` classes, and near-miss utility classes, that don't exist at the USWDS ref. */
export class ClassKnown extends Rule<UswdsContext, Options> {
  constructor(options: Partial<Options>) {
    super({ unknownClasses: "ignore", ...options });
  }

  static schema() {
    return { unknownClasses: { enum: ["ignore", "warn"] } };
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "Every `usa-*` class must exist in USWDS: in its SCSS or in its reference templates. " +
        "Misspelled or invented classes get no styling and no JavaScript behavior. The message " +
        "suggests the closest real class. A class that looks like a USWDS utility (`margin-`, " +
        "`tablet:`, …) but isn't one in the default compiled CSS is a warning, since theme " +
        "settings can enable more utilities.",
    };
  }

  setup(): void {
    const { classes } = loadReferenceData();
    const known = new Set(classes.all);
    const utilities = new Set(classes.utilities);
    this.on("attr", (event: AttributeEvent) => {
      if (event.key.toLowerCase() !== "class" || !event.valueLocation) return;
      const tokens = new DOMTokenList(event.value, event.valueLocation);
      for (const { item, location } of tokens.iterator()) {
        if (item.startsWith("usa-")) {
          if (known.has(item)) continue;
          const expected = suggest(item, classes.all);
          const docs = componentForBlock(blockOf(expected ?? item));
          const message = `"${item}" is not a USWDS class.${expected ? ` Did you mean "${expected}"?` : ""}`;
          this.report(event.target, message, location, { expected, ...docs });
        } else if (utilities.has(item)) {
          continue;
        } else if (UTILITY_PREFIX.test(item) || UTILITY_FAMILY.test(item)) {
          this.reportUtility(event, item, location, classes.utilities);
        } else if (this.options.unknownClasses === "warn") {
          this.report(event.target, `"${item}" is not a USWDS class.`, location, {
            severity: "warning",
          });
        }
      }
    });
  }

  /** Warn on a utility near-miss, suggesting a utility with the same prefix and family. */
  private reportUtility(
    event: AttributeEvent,
    item: string,
    location: Parameters<Rule["report"]>[2],
    all: string[],
  ): void {
    const prefix = item.match(UTILITY_PREFIX)?.[0] ?? "";
    const family = item.slice(prefix.length).split("-")[0];
    const candidates = all.filter(
      (u) =>
        u.startsWith(prefix) &&
        !UTILITY_PREFIX.test(u.slice(prefix.length)) &&
        u.slice(prefix.length).startsWith(`${family}-`),
    );
    const expected = suggestWithin(item, candidates, 2);
    const message =
      `"${item}" is not a USWDS utility class.` + (expected ? ` Did you mean "${expected}"?` : "");
    this.report(event.target, message, location, {
      expected,
      severity: "warning",
      docsUrl: "https://designsystem.digital.gov/utilities/",
    });
  }
}
