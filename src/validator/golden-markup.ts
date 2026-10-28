import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, loadReferenceData } from "./data.js";
import type { GoldenIndex } from "./generate/render-golden.js";

type Entry = GoldenIndex["entries"][number];

/** A package's golden render, with where it came from. */
export interface Golden {
  package: string;
  /** The variant's id within the package, e.g. `usa-accordion~bordered`. */
  variant: string;
  /** The USWDS Twig template the render came from. */
  template: string;
  ref: string;
  markup: string;
}

const indexCache = new Map<string, Entry[]>();

/**
 * Component entries of a ref's golden index, cached per ref. Page templates are left out: they
 * aren't components, and the built package doesn't ship their renders.
 */
function entriesOf(ref: string): Entry[] {
  let entries = indexCache.get(ref);
  if (!entries) {
    const index: GoldenIndex = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, ref, "golden", "index.json"), "utf8"),
    );
    entries = index.entries.filter((e) => e.package !== "templates");
    indexCache.set(ref, entries);
  }
  return entries;
}

/** A package's entries, its base variant (named like the package) first. */
function entriesFor(pkg: string, ref: string): Entry[] {
  const own = entriesOf(ref).filter((e) => e.package === pkg);
  return [...own.filter((e) => e.variant === pkg), ...own.filter((e) => e.variant !== pkg)];
}

/**
 * Component packages that have golden renders.
 *
 * @param ref - A committed ref; defaults to the newest.
 * @throws If `ref` isn't committed.
 */
export function goldenPackages(ref?: string): string[] {
  const { ref: resolved } = loadReferenceData(ref);
  return [...new Set(entriesOf(resolved).map((e) => e.package))].sort();
}

/**
 * The variant ids a package has golden renders for, base variant first; empty for an unknown
 * package.
 *
 * @param pkg - A package name such as `usa-accordion`.
 * @param ref - A committed ref; defaults to the newest.
 * @throws If `ref` isn't committed.
 */
export function goldenVariants(pkg: string, ref?: string): string[] {
  const { ref: resolved } = loadReferenceData(ref);
  return entriesFor(pkg, resolved).map((e) => e.variant);
}

/**
 * Read one golden render: the markup USWDS's own template produces for a content variant.
 *
 * @param pkg - A package name such as `usa-accordion`.
 * @param variant - A variant id (`usa-accordion~bordered`) or its suffix (`bordered`); defaults
 *   to the base variant, or the first one for a package without it.
 * @param ref - A committed ref; defaults to the newest.
 * @throws If the package has no golden renders or the variant isn't one of them; the message
 *   lists the variants that exist.
 */
export function readGolden(pkg: string, variant?: string, ref?: string): Golden {
  const { ref: resolved } = loadReferenceData(ref);
  const entries = entriesFor(pkg, resolved);
  if (!entries.length) throw new Error(`No golden markup for package "${pkg}".`);

  const entry = variant
    ? entries.find((e) => e.variant === variant || e.variant.endsWith(`~${variant}`))
    : entries[0];
  if (!entry) {
    const available = entries.map((e) => e.variant).join(", ");
    throw new Error(`"${pkg}" has no variant "${variant}". Available: ${available}.`);
  }

  const file = path.join(DATA_DIR, resolved, "golden", `${entry.id}.html`);
  return {
    package: pkg,
    variant: entry.variant,
    template: entry.template,
    ref: resolved,
    markup: fs.readFileSync(file, "utf8"),
  };
}
