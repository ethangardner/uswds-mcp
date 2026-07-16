import type { ConditionalGuidanceItem } from "../types.js";

export interface ParsedGuidance {
  dos: string[];
  donts: string[];
  conditionalGuidance: ConditionalGuidanceItem[];
}

// Patterns that indicate conditional guidance requiring user decision
const CONDITIONAL_PATTERNS = [
  { regex: /unless\s+(.+?)(?:\.|$)/i, captureCondition: true },
  {
    regex: /if your (?:program|service|agency|use case)\s+(.+?)(?:[,.]|$)/i,
    captureCondition: true,
  },
  { regex: /depending on\s+(.+?)(?:\.|$)/i, captureCondition: true },
  { regex: /consider whether\s+(.+?)(?:\.|$)/i, captureCondition: true },
  { regex: /you may want to\s+(.+?)(?:\.|$)/i, captureCondition: true },
  { regex: /may (?:include|exclude)\s+(.+?)(?:\.|$)/i, captureCondition: true },
  { regex: /should (?:include|provide) if\s+(.+?)(?:\.|$)/i, captureCondition: true },
  { regex: /omit if\s+(.+?)(?:\.|$)/i, captureCondition: true },
  {
    regex: /(if (?:the )?(?:armed forces|territories|[\w\s]+) (?:are|is) not (?:included|served))/i,
    captureCondition: true,
  },
  { regex: /(appropriate for your audience)/i, captureCondition: true },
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
    const match = text.match(pattern.regex);
    if (match) {
      const condition = pattern.captureCondition && match[1] ? match[1].trim() : match[0];
      return { condition };
    }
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

  // Extract "do" items
  const doBlockRegex = /<div[^>]*class="[^"]*do-dont__do[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  let doMatch: RegExpExecArray | null;

  while ((doMatch = doBlockRegex.exec(rawContent)) !== null) {
    const doItems = extractListItems(doMatch[1]);
    for (const item of doItems) {
      dos.push(item);
      const conditional = detectConditional(item);
      if (conditional) {
        conditionalGuidance.push({
          guidance: item,
          condition: conditional.condition,
          section: "do",
        });
      }
    }
  }

  // Extract "don't" items
  const dontBlockRegex = /<div[^>]*class="[^"]*do-dont__dont[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  let dontMatch: RegExpExecArray | null;

  while ((dontMatch = dontBlockRegex.exec(rawContent)) !== null) {
    const dontItems = extractListItems(dontMatch[1]);
    for (const item of dontItems) {
      donts.push(item);
      const conditional = detectConditional(item);
      if (conditional) {
        conditionalGuidance.push({
          guidance: item,
          condition: conditional.condition,
          section: "dont",
        });
      }
    }
  }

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
