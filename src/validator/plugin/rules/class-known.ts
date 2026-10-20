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

/** The closest real class: same block first, then anything within distance 2. Ties go alphabetically. */
function suggest(cls: string, known: string[]): string | undefined {
  const closest = (candidates: string[], max: number) =>
    candidates
      .map((c) => ({ c, d: levenshtein(cls, c) }))
      .filter(({ d }) => d <= max)
      .sort((x, y) => x.d - y.d || x.c.localeCompare(y.c))[0]?.c;
  const block = blockOf(cls);
  const sameBlock = known.filter((c) => c !== block && blockOf(c) === block);
  // Allow up to half of the part after the `__`/`--` separator to differ, so "header" → "heading"
  // (3 edits). Counting the separator would let "__title" reach the unrelated "__img".
  const partLength = cls.length - block.length - 2;
  return closest(sameBlock, Math.ceil(partLength / 2)) ?? closest(known, 2);
}

/** Reports `usa-*` classes that don't exist at the validator's USWDS ref. */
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
        "suggests the closest real class.",
    };
  }

  setup(): void {
    const { classes } = loadReferenceData();
    const known = new Set(classes.all);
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
        } else if (this.options.unknownClasses === "warn") {
          this.report(event.target, `"${item}" is not a USWDS class.`, location, {
            severity: "warning",
          });
        }
      }
    });
  }
}
