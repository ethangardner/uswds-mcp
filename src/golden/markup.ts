import { getSourceRef, resolveSourceCommit } from "../lib/git-source.js";
import { memo } from "../lib/memo.js";
import { planRenders, renderCase, type RenderCase } from "./render.js";
import { packagesTree } from "./source-tree.js";

/** A package's render, with where it came from. */
export interface Golden {
  package: string;
  /** The variant's id within the package, e.g. `usa-accordion~bordered`. */
  variant: string;
  /** Every variant id the package has, base variant first. */
  variants: string[];
  /** The USWDS Twig template the render came from. */
  template: string;
  /** The USWDS ref the markup was rendered from. */
  ref: string;
  markup: string;
}

/** The package has no renders, so callers can point agents elsewhere. */
export class NoGoldenMarkupError extends Error {}

/** Where renders come from; the default is the server's USWDS source clone. */
export interface GoldenSource {
  commit: () => Promise<string>;
  ref: () => Promise<string>;
  tree: (commit: string) => Promise<string>;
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
 * Component renders from USWDS's own Twig templates at the source's current commit. Each
 * commit's tree is planned once and each render made once; a new commit (the source ref moved)
 * plans afresh. Error messages never include filesystem paths.
 *
 * @param source - Where renders come from; tests pass a fixture.
 */
export function goldenMarkup(
  source: GoldenSource = { commit: resolveSourceCommit, ref: getSourceRef, tree: packagesTree },
) {
  const plans = new Map<string, Promise<{ root: string; cases: RenderCase[] }>>();
  const renders = new Map<string, Promise<string>>();

  /** The source's renders for one package, base variant first, planned once per commit. */
  async function packageCases(pkg: string) {
    let commit: string, ref: string;
    try {
      [commit, ref] = await Promise.all([source.commit(), source.ref()]);
    } catch (err) {
      throw new Error("The USWDS source isn't available, so no markup can be rendered.", {
        cause: err,
      });
    }
    const { root, cases } = await memo(plans, commit, async () => {
      const root = await source.tree(commit);
      return { root, cases: (await planRenders(root)).cases };
    });

    const own = cases.filter((c) => c.package === pkg);
    if (!own.length) throw new NoGoldenMarkupError(`No markup is rendered for package "${pkg}".`);
    const ordered = [
      ...own.filter((c) => c.variant === pkg),
      ...own.filter((c) => c.variant !== pkg),
    ];
    return { commit, ref, root, ordered, variants: ordered.map((c) => c.variant) };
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
   *   a package without it.
   * @throws NoGoldenMarkupError if the package has no renders.
   * @throws If the USWDS source isn't available, the variant isn't one of the package's, the
   *   suffix is ambiguous, or the template fails to render.
   */
  async function readGolden(pkg: string, options: { variant?: string } = {}): Promise<Golden> {
    const { commit, ref, root, ordered, variants } = await packageCases(pkg);
    const id = options.variant ? resolveVariant(pkg, variants, options.variant) : variants[0];
    const found = ordered.find((c) => c.variant === id);
    if (!found) {
      throw new Error(
        `"${pkg}" has no variant "${options.variant}". Available: ${variants.join(", ")}.`,
      );
    }

    const markup = await memo(renders, `${commit}:${found.id}`, () => renderCase(root, found));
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
