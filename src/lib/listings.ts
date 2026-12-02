import type {
  ColorGuidance,
  ComponentSummary,
  ContentStore,
  ContentType,
  PatternSummary,
} from "../types.js";

type Summary = Pick<ColorGuidance, "slug" | "title" | "lead" | "permalink">;

/** The fields every item has, for types whose listing needs nothing more specific. */
const summary = ({ slug, title, lead, permalink }: Summary): Summary => ({
  slug,
  title,
  lead,
  permalink,
});

/**
 * Every item of each content type, in the order and with the fields an agent browsing that type
 * needs: summaries for components, templates and patterns, and full entries for utilities, whose
 * class tables are the point of browsing them.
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
      .map((u) => (brief ? summary(u) : u)),
  "color-guidance": (store) =>
    [...store.colorGuidance.values()].sort((a, b) => a.title.localeCompare(b.title)).map(summary),
};
