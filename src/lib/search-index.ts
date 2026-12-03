import { FENCED_CODE } from "./frontmatter.js";
import type { ContentStore, ContentType, SearchDocument, SearchResult } from "../types.js";

/**
 * A search document for an item whose body is its guidance.
 *
 * @param parts - The body's paragraphs; empty ones are dropped.
 */
function guidanceDocument(
  type: ContentType,
  item: { slug: string; title: string; lead: string; permalink: string },
  parts: Array<string | undefined>,
): SearchDocument {
  const rawBody = parts.filter(Boolean).join("\n\n");
  return {
    type,
    slug: item.slug,
    title: item.title,
    permalink: item.permalink,
    titleText: item.title.toLowerCase(),
    leadText: item.lead.toLowerCase(),
    bodyText: rawBody.toLowerCase(),
    rawBody,
  };
}

/** Headings that label a page's sections rather than name a topic, so they don't score as lead. */
const NAVIGATION_HEADINGS = new Set(["introduction", "further reading", "tools"]);

export function buildSearchIndex(
  content: Pick<
    ContentStore,
    "components" | "templates" | "patterns" | "utilities" | "colorGuidance"
  >,
): SearchDocument[] {
  const index: SearchDocument[] = [];

  for (const component of content.components.values()) {
    const g = component.guidance;
    index.push(
      guidanceDocument("component", component, [
        g.whenToUse,
        g.whenToConsiderSomethingElse,
        g.usability,
        g.accessibility,
        g.implementation,
        g.related,
        component.variants.map((v) => `${v.variant} ${v.description}`).join(" "),
      ]),
    );
  }

  // After components, so a component wins a tie: search's sort keeps index order.
  for (const template of content.templates.values()) {
    const g = template.guidance;
    index.push(
      guidanceDocument("template", template, [
        g.about,
        g.whenToUse,
        g.whenToConsiderSomethingElse,
        g.usability,
        g.accessibility,
        g.implementation,
        g.related,
        ...(template.additionalGuidance ?? []).map((section) => section.content),
        template.componentsUsed?.join(" "),
      ]),
    );
  }

  for (const pattern of content.patterns.values()) {
    const rawBody = [pattern.story, pattern.body].filter(Boolean).join("\n\n");
    index.push({
      type: "pattern",
      slug: pattern.slug,
      title: pattern.title,
      permalink: pattern.permalink,
      titleText: pattern.title.toLowerCase(),
      leadText: (pattern.lead + " " + (pattern.story ?? "")).toLowerCase(),
      bodyText: rawBody.toLowerCase(),
      rawBody,
    });
  }

  for (const utility of content.utilities.values()) {
    const varText = utility.utilities.map((u) => u.var).join(" ");
    index.push({
      type: "utility",
      slug: utility.slug,
      title: utility.title,
      permalink: utility.permalink,
      titleText: utility.title.toLowerCase(),
      leadText: utility.lead.toLowerCase(),
      bodyText: varText.toLowerCase(),
      rawBody: varText,
    });
  }

  for (const page of content.colorGuidance.values()) {
    // A page's lead is a one-line summary; its headings name the guidance a search is after,
    // such as "Magic number" and "Color, contrast, and readability", so they score as lead text.
    // Lines in code examples aren't headings.
    const headings = [...page.body.replace(FENCED_CODE, "").matchAll(/^#{2,6} (.+)$/gm)]
      .map((match) => match[1])
      .filter((heading) => !NAVIGATION_HEADINGS.has(heading.toLowerCase()));
    const lead = [page.lead, ...headings].join(" ");
    index.push(guidanceDocument("color-guidance", { ...page, lead }, [page.body]));
  }

  return index;
}

export function search(
  index: SearchDocument[],
  query: string,
  typeFilter: ContentType | "all" = "all",
  limit = 10,
): SearchResult[] {
  const q = query.toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);

  const results: SearchResult[] = [];

  for (const doc of index) {
    if (typeFilter !== "all" && doc.type !== typeFilter) continue;

    let score = 0;

    // Exact phrase bonuses
    if (doc.titleText.includes(q)) score += 15;
    if (doc.leadText.includes(q)) score += 8;

    // Per-term scoring
    for (const term of terms) {
      if (doc.titleText.includes(term)) score += 10;
      if (doc.leadText.includes(term)) score += 5;
      if (doc.bodyText.includes(term)) score += 1;
    }

    if (score === 0) continue;

    results.push({
      type: doc.type,
      slug: doc.slug,
      title: doc.title,
      permalink: doc.permalink,
      excerpt: makeExcerpt(doc.rawBody, terms),
      score,
    });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function makeExcerpt(text: string, terms: string[]): string {
  if (!text) return "";
  const lower = text.toLowerCase();
  let pos = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1) {
      pos = idx;
      break;
    }
  }
  if (pos === -1) return text.slice(0, 150).replace(/\s+/g, " ").trim() + "...";
  const start = Math.max(0, pos - 60);
  const end = Math.min(text.length, pos + 90);
  const snippet = text.slice(start, end).replace(/\s+/g, " ").trim();
  return (start > 0 ? "..." : "") + snippet + (end < text.length ? "..." : "");
}
