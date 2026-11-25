import type { ConditionalGuidanceItem } from "../types.js";

export interface ParsedGuidance {
  dos: string[];
  donts: string[];
  conditionalGuidance: ConditionalGuidanceItem[];
}

// A lazily-captured condition ends at a period only when it starts a new sentence: followed (after
// any closing markup such as "**" or a quote) by whitespace and a capital letter, or by the end of
// the text. A bare "\." stopped at the first period, which cuts off domains (".gov") and
// abbreviations. Known abbreviations (U.S., e.g., i.e.) are skipped even before a capitalized word
// ("the U.S. Postal Service"); other abbreviations followed by a capital still end the condition.
// These patterns skip the "i" flag — it would make [A-Z] match lowercase too — so leadIn() spells
// out the first letter of each keyword in both cases instead.
const SENTENCE_END = String.raw`(?<!\b(?:U\.S|e\.g|i\.e))\.(?=[*_)\]"']*(?:\s+[A-Z]|$))|$`;
const SENTENCE_OR_CLAUSE_END = String.raw`,|${SENTENCE_END}`;

/**
 * Build a conditional-guidance pattern: a keyword phrase followed by a lazily captured condition.
 *
 * @param prefix - Lowercase keyword phrase; must start with a letter (not a `(?:…)` group),
 *   because its first letter is folded to match either case.
 * @param end - Regex source that terminates the condition. Defaults to a sentence end.
 * @returns A regex whose first capture group is the condition text.
 */
function leadIn(prefix: string, end = SENTENCE_END): RegExp {
  const head = `[${prefix[0].toUpperCase()}${prefix[0]}]${prefix.slice(1)}`;
  return new RegExp(String.raw`${head}\s+(.+?)(?:${end})`);
}

// Patterns that indicate conditional guidance requiring user decision. Group 1 is the condition.
const CONDITIONAL_PATTERNS: RegExp[] = [
  leadIn("unless"),
  leadIn("if your (?:program|service|agency|use case)", SENTENCE_OR_CLAUSE_END),
  leadIn("depending on"),
  leadIn("consider whether"),
  leadIn("you may want to"),
  leadIn("may (?:include|exclude)"),
  leadIn("should (?:include|provide) if"),
  leadIn("omit if"),
  // Abbreviation periods ("U.S.") are single letters followed by a period; a longer word's period
  // ends the sentence, so this can't run across sentences.
  /(if (?:the )?(?:armed forces|territories|(?:[\w\s]|\b[a-z]\.)+) (?:are|is) not (?:included|served))/i,
  /(appropriate for your audience)/i,
];

/**
 * Extract text content from HTML, stripping all tags
 */
function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extract list items from an HTML block
 */
function extractListItems(html: string): string[] {
  const items: string[] = [];
  const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;

  while ((match = liRegex.exec(html)) !== null) {
    const itemText = stripHtmlTags(match[1]);
    if (itemText) {
      items.push(itemText);
    }
  }

  return items;
}

/**
 * Check if text contains conditional language and extract the condition
 */
function detectConditional(text: string): { condition: string } | null {
  for (const pattern of CONDITIONAL_PATTERNS) {
    const match = text.match(pattern);
    if (match) return { condition: match[1].trim() };
  }
  return null;
}

/**
 * Extract structured guidance from raw HTML/markdown content
 * Must be called BEFORE stripLiquid to preserve HTML structure
 */
export function parseGuidance(rawContent: string): ParsedGuidance {
  const dos: string[] = [];
  const donts: string[] = [];
  const conditionalGuidance: ConditionalGuidanceItem[] = [];

  const addBlockItems = (kind: "do" | "dont", target: string[]) => {
    // \b after the class so "do-dont__dont" (a different, longer class) doesn't match "do-dont__do".
    const blockRegex = new RegExp(
      String.raw`<div[^>]*class="[^"]*\bdo-dont__${kind}\b[^"]*"[^>]*>([\s\S]*?)</div>`,
      "gi",
    );
    for (const block of rawContent.matchAll(blockRegex)) {
      for (const item of extractListItems(block[1])) {
        target.push(item);
        const conditional = detectConditional(item);
        if (conditional) {
          conditionalGuidance.push({
            guidance: item,
            condition: conditional.condition,
            section: kind,
          });
        }
      }
    }
  };
  addBlockItems("do", dos);
  addBlockItems("dont", donts);

  // Also scan markdown for considerations sections (fallback for non-HTML patterns)
  const considerationRegex =
    /(?:^|\n)(?:###?\s*)?(?:Considerations?|Usability|When to use)[^\n]*\n([\s\S]*?)(?=\n##|\n###|$)/gi;
  let considerMatch: RegExpExecArray | null;

  while ((considerMatch = considerationRegex.exec(rawContent)) !== null) {
    const sectionText = considerMatch[1];
    const lines = sectionText.split(/\n/).filter((line) => line.trim());

    for (const line of lines) {
      const plainLine = stripHtmlTags(line);
      const conditional = detectConditional(plainLine);
      if (conditional && !conditionalGuidance.some((c) => c.guidance === plainLine)) {
        conditionalGuidance.push({
          guidance: plainLine,
          condition: conditional.condition,
          section: "consideration",
        });
      }
    }
  }

  return { dos, donts, conditionalGuidance };
}
