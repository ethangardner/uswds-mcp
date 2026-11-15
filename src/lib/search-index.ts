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

export function buildSearchIndex(
  content: Pick<ContentStore, "components" | "templates" | "patterns" | "utilities" | "settings">,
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

  for (const group of content.settings.values()) {
    const bodyParts = group.contents.map((item) =>
      [item.name, item.var, item.description].filter(Boolean).join(" "),
    );
    const rawBody = bodyParts.join("\n");
    index.push({
      type: "setting",
      slug: group.slug,
      title: group.name,
      permalink: "/documentation/settings/",
      titleText: group.name.toLowerCase(),
      leadText: (group.description ?? "").toLowerCase(),
      bodyText: rawBody.toLowerCase(),
      rawBody,
    });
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
