import path from "node:path";
import { glob } from "glob";
import { parseFrontMatter, readGuidanceFile } from "../lib/frontmatter.js";
import { loadYaml, tryLoadYaml } from "../lib/yaml-loader.js";
import { COMPONENTS_DIR, SETTINGS_DIR, PACKAGES_FILE, LIFECYCLE_FILE } from "../config.js";
import type { Component, ComponentSetting, ComponentVariant, PackageInfo, LifecycleStatus } from "../types.js";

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

export async function loadComponents(): Promise<Map<string, Component>> {
  const [packagesRaw, lifecycleRaw] = await Promise.all([
    loadYaml<PackageData[]>(PACKAGES_FILE),
    loadYaml<LifecycleData>(LIFECYCLE_FILE),
  ]);

  // Build lookup maps
  const packagesByName = new Map<string, PackageInfo>();
  for (const pkg of packagesRaw) {
    packagesByName.set(pkg.name, {
      fullSize: pkg.fullSize,
      sourceSize: pkg.sourceSize,
      dependencies: pkg.dependencies ?? [],
    });
  }

  const lifecycleByName = new Map<string, LifecycleStatus>();
  for (const item of lifecycleRaw.components) {
    lifecycleByName.set(item.name.toLowerCase(), {
      statusMajor: item.status_major,
      statusMinor: item.status_minor,
      url: item.url,
    });
  }

  // Discover all component markdown files
  const files = await glob(`${COMPONENTS_DIR}/**/*.md`, { nodir: true });

  // Filter to primary component files only
  const components = new Map<string, Component>();

  await Promise.all(
    files.map(async (filePath) => {
      const { data } = await parseFrontMatter<ComponentFrontMatter>(filePath);

      if (data.type !== "component") return;
      if (!data.permalink) return;

      // Only include canonical component pages: /components/{slug}/
      const permalinkMatch = data.permalink.match(/^\/components\/([^/]+)\/?$/);
      if (!permalinkMatch) return;

      const slug = permalinkMatch[1];
      const guidanceDir = path.join(COMPONENTS_DIR, slug, "guidance");

      const [whenToUse, whenToConsider, usability, accessibility, implementation, related] =
        await Promise.all([
          readGuidanceFile(path.join(guidanceDir, "when-to-use.md")),
          readGuidanceFile(path.join(guidanceDir, "when-to-consider-something-else.md")),
          readGuidanceFile(path.join(guidanceDir, "usability.md")),
          readGuidanceFile(path.join(guidanceDir, "accessibility.md")),
          readGuidanceFile(path.join(guidanceDir, "implementation.md")),
          readGuidanceFile(path.join(guidanceDir, "related.md")),
        ]);

      const settingsData = await tryLoadYaml<SettingsData>(
        path.join(SETTINGS_DIR, `${slug}.yml`)
      );

      const pkg = data.component?.package ?? "";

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
          whenToUse,
          whenToConsiderSomethingElse: whenToConsider,
          usability,
          accessibility,
          implementation,
          related,
        },
        packageInfo: packagesByName.get(pkg),
        lifecycleStatus: lifecycleByName.get((data.title ?? slug).toLowerCase()),
      };

      components.set(slug, component);
    })
  );

  return components;
}
