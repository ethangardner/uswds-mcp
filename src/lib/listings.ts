import type {
  ComponentSummary,
  ContentStore,
  ContentType,
  ItemSummary,
  PatternSummary,
} from "../types.js";

/** The fields every item has, for types whose listing needs nothing more specific. */
const summary = ({ slug, title, lead, permalink }: ItemSummary): ItemSummary => ({
  slug,
  title,
  lead,
  permalink,
});

/**
 * Every item of each content type, in the order and with the fields an agent browsing that type
 * needs: summaries for components, templates and patterns, and for utilities, their utilities
 * tables, which are the point of browsing them. Their classes are left to `get_utility`.
 *
 * @param brief - List utilities as summaries too. Listing every type at once sets it, since the
 *   full utility entries are most of that response's size.
 */
export const LISTINGS: Record<ContentType, (store: ContentStore, brief: boolean) => unknown[]> = {
  component: (store) =>
    [...store.components.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(
        ({ slug, title, lead, package: pkg, status, permalink }): ComponentSummary => ({
          slug,
          title,
          lead,
          package: pkg,
          status,
          permalink,
        }),
      ),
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
      .map(
        ({ slug, title, story, lead, permalink, category, subCategory }): PatternSummary => ({
          slug,
          title,
          story,
          lead,
          permalink,
          category,
          subCategory,
        }),
      ),
  utility: (store, brief) =>
    [...store.utilities.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((u) => (brief ? summary(u) : { ...summary(u), utilities: u.utilities })),
  "color-guidance": (store) =>
    [...store.colorGuidance.values()].sort((a, b) => a.title.localeCompare(b.title)).map(summary),
};
