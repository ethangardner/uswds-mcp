import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DATA_DIR, loadReferenceData } from "./data.js";
import type { GoldenIndex } from "./generate/render-golden.js";
import docs from "./plugin/docs.json" with { type: "json" };
import { loadSpecFiles, loadSpecs } from "./specs/index.js";
import { ComponentSpecSchema } from "./specs/schema.js";

/**
 * The anatomy bundle contract consumed outside the validator (the HTML → web components
 * conversion). Bump `ANATOMY_SCHEMA_VERSION` per docs/validator/anatomy-export.md: major for a
 * removed or retyped field, minor for an added field, patch for a description-only change.
 */
export const ANATOMY_SCHEMA_VERSION = "1.0.0";

export const AnatomyBundleSchema = z
  .object({
    schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    uswdsVersion: z.string(),
    component: z.string(),
    package: z.string(),
    docsUrl: z.string(),
    /** The hand-authored spec, or null when the package has none yet. */
    spec: ComponentSpecSchema.nullable(),
    /** Golden renders: the reference source markup, one per template × content variant. */
    variants: z.array(
      z.object({
        id: z.string(),
        variant: z.string(),
        contentFile: z.string().nullable(),
        template: z.string(),
        kind: z.enum(["page", "fragment"]),
        html: z.string(),
      }),
    ),
    /** The package block's BEM vocabulary. */
    classes: z.object({
      elements: z.array(z.string()),
      modifiers: z.array(z.string()),
      elementModifiers: z.record(z.string(), z.array(z.string())),
    }),
    /** Classes USWDS JavaScript adds at runtime: never in source markup. */
    jsGenerated: z.array(z.string()),
    /** Every file the bundle was derived from (uswds repo paths at the ref, and uswds-site). */
    sources: z.array(z.string()),
  })
  .strict();

export type AnatomyBundle = z.infer<typeof AnatomyBundleSchema>;

/**
 * @throws A clear error when the golden renders are absent: `dist/` doesn't ship them (they're
 *   test data), so the built package can't build bundles.
 */
function goldenIndex(ref: string): GoldenIndex {
  const file = path.join(DATA_DIR, ref, "golden", "index.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    throw new Error(
      `Golden renders for ${ref} not found at ${file}. Anatomy bundles need a source checkout of this repository; the built package doesn't ship golden renders.`,
      { cause: error },
    );
  }
}

/** Packages with golden renders or a spec; page templates aren't components. */
function packages(ref: string): string[] {
  const rendered = goldenIndex(ref).entries.map((e) => e.package);
  const specified = loadSpecs().map((s) => s.package);
  return [...new Set([...rendered, ...specified])].filter((p) => p !== "templates").sort();
}

const specFor = (pkg: string) => loadSpecs().find((s) => s.package === pkg) ?? null;
const slugFor = (pkg: string) =>
  specFor(pkg)?.component ?? (docs as Record<string, string>)[pkg] ?? pkg.replace(/^_?usa-/, "");

/**
 * The anatomy bundle for one component at a ref: its spec, golden variants, class vocabulary,
 * and JS-generated classes. Reads golden renders from the source tree's committed data, so it
 * needs a checkout of this repository (`dist/` doesn't ship golden renders).
 *
 * @param key - A package (`usa-accordion`) or component slug (`accordion`). Several packages
 *   share a docs slug (`header`), in which case the first package by name is used; prefer
 *   packages.
 * @param ref - USWDS ref; defaults to the newest committed ref.
 * @throws If the ref has no data, the golden renders are missing (built package), or the key
 *   matches no package.
 */
export function getAnatomy(key: string, ref?: string): AnatomyBundle {
  const data = loadReferenceData(ref);
  const all = packages(data.ref);
  const pkg = all.includes(key) ? key : all.find((p) => slugFor(p) === key);
  if (!pkg)
    throw new Error(`No USWDS component "${key}" at ${data.ref}. Packages: ${all.join(", ")}.`);

  const spec = specFor(pkg);
  const dir = path.join(DATA_DIR, data.ref, "golden");
  const variants = goldenIndex(data.ref)
    .entries.filter((e) => e.package === pkg)
    .map(({ id, variant, contentFile, template, kind }) => ({
      id,
      variant,
      contentFile,
      template,
      kind,
      html: fs.readFileSync(path.join(dir, `${id}.html`), "utf8"),
    }));
  const { elements = [], modifiers = [], elementModifiers = {} } = data.classes.blocks[pkg] ?? {};
  const jsGenerated = Object.entries(data.jsGenerated.classes)
    .filter(([, g]) => g.package === pkg)
    .map(([cls]) => cls)
    .sort();
  const sources = [
    ...(spec?.sources ?? []).map((s) => s.replace(/:\d+$/, "")),
    ...variants.flatMap((v) => [v.template, ...(v.contentFile ? [v.contentFile] : [])]),
    ...(jsGenerated.length ? [`packages/${pkg}/src/index.js`] : []),
  ];
  const slug = slugFor(pkg);
  return {
    schemaVersion: ANATOMY_SCHEMA_VERSION,
    uswdsVersion: data.ref,
    component: slug,
    package: pkg,
    docsUrl: `https://designsystem.digital.gov${spec?.docs ?? `/components/${slug}/`}`,
    spec,
    variants,
    classes: { elements, modifiers, elementModifiers },
    jsGenerated,
    sources: [...new Set(sources)].sort(),
  };
}

/** Every exportable component at a ref, with its spec file (null when unspecified). */
export function anatomyIndex(ref?: string) {
  const { ref: resolved } = loadReferenceData(ref);
  const specFiles = loadSpecFiles();
  return {
    schemaVersion: ANATOMY_SCHEMA_VERSION,
    uswdsVersion: resolved,
    components: packages(resolved).map((pkg) => ({
      package: pkg,
      component: slugFor(pkg),
      file: `${pkg}.json`,
      spec: specFiles.find((f) => f.spec.package === pkg)?.file ?? null,
    })),
  };
}
