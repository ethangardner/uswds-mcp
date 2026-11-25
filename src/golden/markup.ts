import { USWDS_SOURCE_ROOT, USWDS_VERSION, releaseTag } from "../config.js";
import { memo } from "../lib/memo.js";
import { planRenders, renderCase, type RenderCase } from "./render.js";

/** A package's render, with where it came from. */
export interface Golden {
  package: string;
  /** The variant's id within the package, e.g. `usa-accordion~bordered`. */
  variant: string;
  /** Every variant id the package has, base variant first. */
  variants: string[];
  /** The USWDS Twig template the render came from. */
  template: string;
  /** The pinned release's tag, e.g. `v3.14.0`. */
  ref: string;
  markup: string;
}

/** The package has no renders, so callers can point agents elsewhere. */
export class NoGoldenMarkupError extends Error {}

/**
 * Packages whose base variant (named after the package) is a worse default than another of its
 * variants. `usa-icon`'s base variant is Storybook's full icon gallery — every icon in the
 * sprite, rendered at once (~68k tokens) — while `usa-icon--sizes` is an ordinary single-icon
 * usage example. The gallery stays listed and reachable by id; only the no-variant default
 * changes.
 */
const DEFAULT_VARIANT_OVERRIDES: Record<string, string> = {
  "usa-icon": "usa-icon--sizes",
};

/**
 * USWDS's templates reference assets (`<use>` sprite hrefs, images) under its own development
 * path, `./img/`, which an app using the markup doesn't serve.
 *
 * @param markup - Rendered markup.
 * @returns A `note` field telling the agent to repoint those paths when the markup has any, else
 *   nothing, ready to spread into a tool result.
 */
export function devAssetNote(markup: string): { note?: string } {
  if (!markup.includes("./img/")) return {};
  return {
    note:
      "This markup references assets under ./img/ (e.g. sprite.svg), USWDS's own development " +
      "path. Point them at wherever this app serves its own copies.",
  };
}

/**
 * Resolve a requested variant to one of a package's variant ids. Tried in order, and the first
 * tier with a match wins: the exact id; the package plus `~` or `--` and the request
 * (`striped` is `usa-table~striped`, not the `usa-table--scrollable~striped` that also ends in
 * `~striped`); then any id ending in `~` or `--` plus the request.
 *
 * @param pkg - A package name such as `usa-table`.
 * @param variants - The package's variant ids.
 * @param requested - An id or a suffix of one.
 * @returns The variant id, or undefined when nothing matches.
 * @throws If a tier matches more than one id, since picking one would return markup for a
 *   different variant than the caller meant; the message lists the candidates.
 */
export function resolveVariant(
  pkg: string,
  variants: string[],
  requested: string,
): string | undefined {
  const tiers: Array<(id: string) => boolean> = [
    (id) => id === requested,
    (id) => id === `${pkg}~${requested}` || id === `${pkg}--${requested}`,
    (id) => id.endsWith(`~${requested}`) || id.endsWith(`--${requested}`),
  ];
  for (const matches of tiers) {
    const found = variants.filter(matches);
    if (found.length > 1) {
      throw new Error(
        `"${requested}" matches more than one variant of "${pkg}": ${found.join(", ")}. ` +
          "Pass the full id.",
      );
    }
    if (found.length === 1) return found[0];
  }
}

/**
 * Component renders from USWDS's own Twig templates in the cached source tree at the pinned
 * commit, which never changes once fetched. The tree is planned once and each render made once.
 * Error messages never include filesystem paths.
 *
 * @param root - The directory containing `packages/`; tests pass a fixture.
 */
export function goldenMarkup(root = USWDS_SOURCE_ROOT) {
  const ref = releaseTag(USWDS_VERSION);
  const plans = new Map<string, Promise<RenderCase[]>>();
  const renders = new Map<string, Promise<string>>();

  /** The source's renders for one package, base variant first. */
  async function packageCases(pkg: string) {
    const cases = await memo(plans, root, () =>
      planRenders(root).then(
        (p) => p.cases,
        (err: unknown) => {
          throw new Error("The USWDS source isn't available, so no markup can be rendered.", {
            cause: err,
          });
        },
      ),
    );

    const own = cases.filter((c) => c.package === pkg);
    if (!own.length) throw new NoGoldenMarkupError(`No markup is rendered for package "${pkg}".`);
    const ordered = [
      ...own.filter((c) => c.variant === pkg),
      ...own.filter((c) => c.variant !== pkg),
    ];
    return { ordered, variants: ordered.map((c) => c.variant) };
  }

  /**
   * List a package's variant ids without rendering any, e.g. to pick one before rendering it.
   *
   * @param pkg - A package name such as `usa-accordion`, or `templates` for the page and form
   *   templates.
   * @returns The variant ids, base variant first.
   * @throws NoGoldenMarkupError if the package has no renders.
   * @throws If the USWDS source isn't available.
   */
  async function variantsOf(pkg: string): Promise<string[]> {
    return (await packageCases(pkg)).variants;
  }

  /**
   * Render one variant of a package.
   *
   * @param pkg - A package name such as `usa-accordion`, or `templates` for the page and form
   *   templates.
   * @param options.variant - A variant id (`usa-accordion~bordered`) or a suffix of one
   *   (`bordered`, see {@link resolveVariant}); defaults to the base variant, or the first one for
   *   a package without it; a package listed in `DEFAULT_VARIANT_OVERRIDES` defaults to its
   *   override instead (`usa-icon` to `usa-icon--sizes`).
   * @throws NoGoldenMarkupError if the package has no renders.
   * @throws If the USWDS source isn't available, the variant isn't one of the package's, the
   *   suffix is ambiguous, or the template fails to render.
   */
  async function readGolden(pkg: string, options: { variant?: string } = {}): Promise<Golden> {
    const { ordered, variants } = await packageCases(pkg);
    const override = DEFAULT_VARIANT_OVERRIDES[pkg];
    const defaultId = override && variants.includes(override) ? override : variants[0];
    const id = options.variant ? resolveVariant(pkg, variants, options.variant) : defaultId;
    const found = ordered.find((c) => c.variant === id);
    if (!found) {
      throw new Error(
        `"${pkg}" has no variant "${options.variant}". Available: ${variants.join(", ")}.`,
      );
    }

    const markup = await memo(renders, found.id, () => renderCase(root, found));
    return {
      package: pkg,
      variant: found.variant,
      variants,
      template: found.template,
      ref,
      markup,
    };
  }

  return { readGolden, variantsOf };
}

export const { readGolden, variantsOf } = goldenMarkup();
