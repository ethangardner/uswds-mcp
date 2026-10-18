import { DOMTokenList, Rule, type AttributeEvent, type RuleDocumentation } from "html-validate";
import { loadReferenceData } from "../../data.js";
import { loadDeprecations } from "../../specs/deprecations.js";
import { blockOf, componentForBlock, type UswdsContext } from "../context.js";
import { isDynamic } from "../dynamic.js";

interface Options {
  /** What to do with classes that don't start with `usa-`. */
  unknownClasses: "ignore" | "warn";
  /** USWDS ref whose vocabulary to check against; defaults to the newest committed ref. */
  ref?: string;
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
  return suggestWithin(cls, sameBlock, Math.ceil(partLength / 2)) ?? suggestWithin(cls, known, 2);
}

/**
 * Responsive and state prefixes USWDS can generate. Theme settings turn some on that the
 * default compiled CSS lacks (`focus:`, `widescreen:`), so a prefix missing from the
 * vocabulary says nothing about whether the class is valid.
 */
const UTILITY_PREFIX =
  /^((mobile|mobile-lg|tablet|tablet-lg|desktop|desktop-lg|widescreen|card|card-lg|hover|focus|active|visited):)+/;

/** Utility families that projects rarely reuse, so a near-miss is reported by default. */
const UTILITY_FAMILY =
  /^(margin|padding|bg|radius|shadow|minw|maxw|minh|maxh|measure|line-height)-/;

/**
 * Families whose names projects commonly reuse for their own classes (`text-muted`,
 * `flex-center`). They are checked only when `unknownClasses` is `"warn"`.
 */
const SHARED_FAMILY = /^(text|font|grid|flex|display|border|width|height)-/;

/** The variant prefixes (`tablet:`, `hover:`) the compiled CSS actually ships. */
function enabledPrefixes(utilities: string[]): Set<string> {
  const prefixes = new Set<string>();
  for (const utility of utilities) {
    for (const prefix of utility.match(UTILITY_PREFIX)?.[0].split(":") ?? []) prefixes.add(prefix);
  }
  return prefixes;
}

/** Reports `usa-*` classes, and near-miss utility classes, that don't exist at the USWDS ref. */
export class ClassKnown extends Rule<UswdsContext, Options> {
  constructor(options: Partial<Options>) {
    super({ unknownClasses: "ignore", ...options });
  }

  static schema() {
    return { unknownClasses: { enum: ["ignore", "warn"] }, ref: { type: "string" } };
  }

  documentation(): RuleDocumentation {
    return {
      description:
        "Every `usa-*` class must exist in USWDS: in its SCSS or in its reference templates. " +
        "Misspelled or invented classes get no styling and no JavaScript behavior. The message " +
        "suggests the closest real class. A class that looks like a USWDS utility (`margin-`, " +
        "`tablet:`, …) but isn't one in the default compiled CSS is a warning. A variant " +
        "prefix the default CSS doesn't ship (`widescreen:`, `focus:`) is not reported when " +
        "its base utility exists, since theme settings can enable more variants. Families " +
        "projects often reuse (`text-`, `flex-`, …) are checked only with `unknownClasses: " +
        '"warn"`.',
    };
  }

  setup(): void {
    const { classes } = loadReferenceData(this.options.ref);
    // Deprecated classes can outlive their CSS (usa-breadcrumb--wrap is kept as a no-op);
    // uswds/deprecated reports them, so they aren't unknown.
    const deprecated = loadDeprecations().flatMap((d) => (d.class ? [d.class] : []));
    const known = new Set([...classes.all, ...deprecated]);
    const utilities = new Set(classes.utilities);
    const enabled = enabledPrefixes(classes.utilities);
    this.on("attr", (event: AttributeEvent) => {
      if (event.key.toLowerCase() !== "class" || !event.valueLocation) return;
      const tokens = new DOMTokenList(event.value, event.valueLocation);
      for (const { item, location } of tokens.iterator()) {
        if (isDynamic(item)) continue;
        if (item.startsWith("usa-")) {
          if (known.has(item)) continue;
          const expected = suggest(item, classes.all);
          const docs = componentForBlock(blockOf(expected ?? item));
          const message = `"${item}" is not a USWDS class.${expected ? ` Did you mean "${expected}"?` : ""}`;
          this.report(event.target, message, location, { expected, ...docs });
        } else if (utilities.has(item)) {
          continue;
        } else if (UTILITY_PREFIX.test(item)) {
          this.reportPrefixed(event, item, location, classes.utilities, utilities, enabled);
        } else if (
          UTILITY_FAMILY.test(item) ||
          (SHARED_FAMILY.test(item) && this.options.unknownClasses === "warn")
        ) {
          this.reportUtility(event, item, location, classes.utilities);
        } else if (this.options.unknownClasses === "warn") {
          this.report(event.target, `"${item}" is not a USWDS class.`, location, {
            severity: "warning",
          });
        }
      }
    });
  }

  /**
   * Handle a variant-prefixed class that isn't in the vocabulary. When the prefix is one the
   * compiled CSS doesn't ship, the class may be valid under project theme settings, so only
   * the unprefixed base utility is checked.
   */
  private reportPrefixed(
    event: AttributeEvent,
    item: string,
    location: Parameters<Rule["report"]>[2],
    all: string[],
    utilities: Set<string>,
    enabled: Set<string>,
  ): void {
    const prefix = item.match(UTILITY_PREFIX)![0];
    const prefixes = prefix.split(":").filter(Boolean);
    if (prefixes.every((p) => enabled.has(p))) {
      this.reportUtility(event, item, location, all);
      return;
    }
    const base = item.slice(prefix.length);
    if (utilities.has(base)) return;

    const family = base.split("-")[0];
    const candidates = all.filter((u) => !u.includes(":") && u.startsWith(`${family}-`));
    const suggestion = suggestWithin(base, candidates, 2);
    const expected = suggestion && prefix + suggestion;
    const message =
      `"${item}" is not a USWDS utility class: "${base}" does not exist.` +
      (expected ? ` Did you mean "${expected}"?` : "");
    this.report(event.target, message, location, {
      expected,
      severity: "warning",
      docsUrl: "https://designsystem.digital.gov/utilities/",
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
