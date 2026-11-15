import type { Template } from "../types.js";

/** Site slugs whose USWDS Twig template id isn't `usa-<slug>`. */
const TWIG_ID_EXCEPTIONS: Record<string, string> = {
  documentation: "usa-docs",
  "404": "usa-error",
  "multiple-sign-in": "usa-sign-in--multiple",
};

/**
 * The id of the USWDS Twig template (in `packages/templates`) that renders a site template.
 *
 * @param template - A template from the store.
 * @returns The base variant id, e.g. `usa-landing` or `usa-error` for the 404 page.
 */
export function twigId(template: Template): string {
  return TWIG_ID_EXCEPTIONS[template.slug] ?? `usa-${template.slug}`;
}

function namesFor(template: Template): string[] {
  const id = twigId(template);
  const permalinkSegment = template.permalink.split("/").filter(Boolean).at(-1);
  return [
    template.slug,
    template.slug.replace(/-(page|form)$/, ""),
    id,
    id.replace(/^usa-/, ""),
    ...(permalinkSegment ? [permalinkSegment] : []),
  ];
}

/**
 * Find a template by any name an agent is likely to use for it, ignoring case. Every name comes
 * from the site and USWDS sources, so a new template gets its aliases without a hand-kept list:
 * the slug (`address-form`), the slug without `-page` or `-form` (`address`), the last segment
 * of its permalink (`landing-page`, `multiple-sign-in-options`), and its Twig id with or without
 * `usa-` (`usa-error`, `error` for the 404 page).
 *
 * @param templates - The store's templates, keyed by slug.
 * @param name - The name the caller passed.
 * @returns The template, or undefined when no template answers to the name.
 */
export function findTemplate(templates: Map<string, Template>, name: string): Template | undefined {
  const wanted = name.toLowerCase();
  return (
    templates.get(wanted) ??
    [...templates.values()].find((t) => namesFor(t).some((n) => n.toLowerCase() === wanted))
  );
}
