import type { ContentStore, ContentType } from "../types.js";

/**
 * Every item of each content type, in the order and with the fields an agent browsing that type
 * needs: summaries for components, templates and patterns, and full entries for utilities, whose
 * class tables are the point of browsing them.
 */
export const LISTINGS: Record<ContentType, (store: ContentStore) => unknown[]> = {
  component: (store) =>
    [...store.components.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(({ slug, title, lead, package: pkg, status, permalink }) => ({
        slug,
        title,
        lead,
        package: pkg,
        status,
        permalink,
      })),
  template: (store) =>
    [...store.templates.values()]
      .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title))
      .map(({ slug, title, lead, permalink, category, package: pkg }) => ({
        slug,
        title,
        lead,
        permalink,
        category,
        ...(pkg ? { package: pkg } : {}),
      })),
  pattern: (store) =>
    [...store.patterns.values()]
      .sort(
        (a, b) =>
          (a.subCategory ?? "").localeCompare(b.subCategory ?? "") ||
          a.title.localeCompare(b.title),
      )
      .map(({ slug, title, story, lead, permalink, category, subCategory }) => ({
        slug,
        title,
        story,
        lead,
        permalink,
        category,
        subCategory,
      })),
  utility: (store) => [...store.utilities.values()].sort((a, b) => a.title.localeCompare(b.title)),
};
