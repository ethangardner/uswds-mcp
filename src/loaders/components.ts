import path from "node:path";
import { glob } from "glob";
import { parseFrontMatter, readGuidanceFile, loadInitNote } from "../lib/frontmatter.js";
import { CONDITIONAL_JS, jsRequirement } from "../lib/js-requirements.js";
import { tryLoadYaml } from "../lib/yaml-loader.js";
import {
  COMPONENTS_DIR,
  SETTINGS_DIR,
  PACKAGES_FILE,
  LIFECYCLE_FILE,
  SITE_DIR,
  USWDS_SOURCE_ROOT,
} from "../config.js";
import type {
  Component,
  ComponentSetting,
  ComponentVariant,
  PackageInfo,
  LifecycleStatus,
  JsInitialization,
} from "../types.js";
import { readFile } from "node:fs/promises";

interface ComponentFrontMatter {
  type?: string;
  title?: string;
  lead?: string;
  permalink?: string;
  component?: {
    name?: string;
    status?: string;
    package?: string;
  };
  variants?: ComponentVariant[];
}

interface PackageData {
  name: string;
  fullSize: number;
  sourceSize: number;
  dependencies?: string[];
}

interface LifecycleData {
  components: Array<{
    name: string;
    status_major: string;
    status_minor: string;
    url: string;
  }>;
}

interface SettingsData {
  name: string;
  contents?: ComponentSetting[];
}

// Components that require uswds-init.js in <head>
const INIT_REQUIRED_COMPONENTS = new Set(["banner", "header", "modal"]);

async function aggregateVariantGuidance(
  guidanceDir: string,
  guidanceType: string,
): Promise<string | undefined> {
  const topLevel = await readGuidanceFile(path.join(guidanceDir, `${guidanceType}.md`));

  // Check for variant-level guidance
  const variantsDir = path.join(guidanceDir, "variants");
  let variantGuidance: string[] = [];

  try {
    // Sorted for deterministic, predictable ordering — glob's own order
    // isn't guaranteed, and an unlabeled, order-dependent concatenation
    // previously made it impossible to tell which variant a given
    // paragraph described (confirmed live: header's "about" guidance came
    // back with "extended-mega" content first, ahead of "basic", with no
    // heading distinguishing them).
    const variantDirs = (await glob(`${variantsDir}/*/`)).sort();
    variantGuidance = (
      await Promise.all(
        variantDirs.map(async (vDir) => {
          const content = await readGuidanceFile(path.join(vDir, `${guidanceType}.md`));
          if (!content) return undefined;
          const variantName = path.basename(vDir); // path.basename strips any trailing slash
          return `**${variantName} variant:**\n\n${content}`;
        }),
      )
    ).filter((g): g is string => !!g);
  } catch {
    // No variants directory
  }

  if (!topLevel && variantGuidance.length === 0) return undefined;

  return [topLevel, ...variantGuidance].filter(Boolean).join("\n\n---\n\n");
}

/**
 * Work out what JS and init-script setup a component needs.
 *
 * @param slug - Component slug, used for the init-script list.
 * @param sourceRoot - Directory containing `packages/`.
 * @param pkgName - The component's USWDS package.
 * @returns `undefined` when it needs neither JS nor the init script. `requiresJs` is true only
 *   when every use needs JS; packages whose JS acts on specific markup get `requiredWhen`.
 */
async function detectJsInitialization(
  slug: string,
  sourceRoot: string,
  pkgName: string,
): Promise<JsInitialization | undefined> {
  const requiresInitScript = INIT_REQUIRED_COMPONENTS.has(slug);
  const requirement = jsRequirement(sourceRoot, pkgName);
  const requiresJs = requirement === "always";
  const requiredWhen = requirement === "conditional" ? CONDITIONAL_JS[pkgName].when : undefined;

  let initNote: string | undefined;
  if (requiresInitScript) {
    // Load init-note.html content - it should be loaded globally
    try {
      initNote = await readFile(path.join(SITE_DIR, "_includes/init-note.html"), "utf8");
    } catch {
      // Fallback message
      initNote = "This component requires uswds-init.js loaded in the <head> to prevent FOUC.";
    }
  }

  if (!requiresJs && !requiresInitScript && !requiredWhen) return undefined;

  return { requiresJs, requiredWhen, requiresInitScript, initNote };
}

/**
 * Load every component's guidance, settings, package and lifecycle data from the pinned site.
 *
 * @param sourceRoot - The directory containing `packages/`, used to detect `requiresJs`; tests
 *   pass a fixture.
 * @returns Components keyed by slug. Files with invalid front matter are skipped with a warning.
 */
export async function loadComponents(
  sourceRoot = USWDS_SOURCE_ROOT,
): Promise<Map<string, Component>> {
  // Load init-note.html for include resolution
  await loadInitNote(path.join(SITE_DIR, "_includes"));

  const [packagesRaw, lifecycleRaw] = await Promise.all([
    tryLoadYaml<PackageData[]>(PACKAGES_FILE),
    tryLoadYaml<LifecycleData>(LIFECYCLE_FILE),
  ]);

  if (!packagesRaw) {
    process.stderr.write(
      `Warning: could not load ${PACKAGES_FILE}; package sizes/deps will be unavailable.\n`,
    );
  }
  if (!lifecycleRaw) {
    process.stderr.write(
      `Warning: could not load ${LIFECYCLE_FILE}; lifecycle status will be unavailable.\n`,
    );
  }

  // Build lookup maps
  const packagesByName = new Map<string, PackageInfo>();
  for (const pkg of packagesRaw ?? []) {
    packagesByName.set(pkg.name, {
      fullSize: pkg.fullSize,
      sourceSize: pkg.sourceSize,
      dependencies: pkg.dependencies ?? [],
    });
  }

  const lifecycleByName = new Map<string, LifecycleStatus>();
  for (const item of lifecycleRaw?.components ?? []) {
    lifecycleByName.set(item.name.toLowerCase(), {
      statusMajor: item.status_major,
      statusMinor: item.status_minor,
      url: item.url,
    });
  }

  // Discover all component doc files. Most components' primary page is
  // .md, but `header` is a confirmed exception (`_components/header/header.html`)
  // — it has full, correct `type: component` frontmatter but was silently
  // excluded from every catalog tool because this glob only matched .md.
  // Widened to catch any future components authored the same way.
  const files = await glob(`${COMPONENTS_DIR}/**/*.{md,html}`, { nodir: true });

  // Filter to primary component files only
  const components = new Map<string, Component>();

  await Promise.all(
    files.map(async (filePath) => {
      let data: ComponentFrontMatter;
      try {
        ({ data } = await parseFrontMatter<ComponentFrontMatter>(filePath));
      } catch (err) {
        process.stderr.write(
          `Warning: skipping component file with invalid front matter: ${filePath} (${String(err)})\n`,
        );
        return;
      }

      if (data.type !== "component") return;
      if (!data.permalink) return;

      // Only include canonical component pages: /components/{slug}/
      const permalinkMatch = data.permalink.match(/^\/components\/([^/]+)\/?$/);
      if (!permalinkMatch) return;

      const slug = permalinkMatch[1];
      // Not COMPONENTS_DIR/slug/guidance: a component's on-disk directory name can differ from
      // its permalink-derived slug (e.g. _components/sidenav/ serves /components/side-navigation/).
      const guidanceDir = path.join(path.dirname(filePath), "guidance");

      const [
        about,
        whenToUse,
        whenToConsider,
        usability,
        accessibility,
        implementation,
        related,
        settingsData,
      ] = await Promise.all([
        // "about" holds the most direct variant-selection guidance for
        // components with multiple variants (e.g. header's basic vs
        // extended vs megamenu) — confirmed by reading the source content
        // directly (e.g. _components/header/guidance/variants/{basic,extended}/about.md),
        // it was never fetched here at all, not merely under-attributed.
        aggregateVariantGuidance(guidanceDir, "about"),
        aggregateVariantGuidance(guidanceDir, "when-to-use"),
        aggregateVariantGuidance(guidanceDir, "when-to-consider-something-else"),
        aggregateVariantGuidance(guidanceDir, "usability"),
        aggregateVariantGuidance(guidanceDir, "accessibility"),
        aggregateVariantGuidance(guidanceDir, "implementation"),
        aggregateVariantGuidance(guidanceDir, "related"),
        tryLoadYaml<SettingsData>(path.join(SETTINGS_DIR, `${slug}.yml`)),
      ]);

      const pkg = data.component?.package ?? "";
      const jsInitialization = await detectJsInitialization(slug, sourceRoot, pkg);

      const component: Component = {
        slug,
        title: data.title ?? slug,
        lead: data.lead ?? "",
        permalink: data.permalink,
        package: pkg,
        status: data.component?.status ?? "unknown",
        variants: data.variants ?? [],
        settings: settingsData?.contents ?? [],
        guidance: {
          about,
          whenToUse,
          whenToConsiderSomethingElse: whenToConsider,
          usability,
          accessibility,
          implementation,
          related,
        },
        packageInfo: packagesByName.get(pkg),
        lifecycleStatus: lifecycleByName.get((data.title ?? slug).toLowerCase()),
        jsInitialization,
      };

      components.set(slug, component);
    }),
  );

  return components;
}
