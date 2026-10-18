import yaml from "js-yaml";

export interface LifecycleStatus {
  name: string;
  status_major: string;
  status_minor: string;
  url: string;
}

/**
 * Lifecycle status per USWDS package, from uswds-site `_data/lifecycle-status.yml`. Components
 * are linked to packages through their docs URL slug and the block → slug catalog
 * (`plugin/docs.json`); proposals and anything without a package are left out.
 *
 * @param yamlText - The lifecycle file's contents.
 * @param slugToPackage - Docs slug → package, e.g. `input-mask` → `usa-input-mask`.
 */
export function buildLifecycle(
  yamlText: string,
  slugToPackage: Record<string, string>,
): Record<string, LifecycleStatus> {
  const { components } = yaml.load(yamlText) as { components: LifecycleStatus[] };
  const byPackage: Record<string, LifecycleStatus> = {};
  for (const c of components) {
    const slug = c.url.match(/\/components\/([^/]+)\/?$/)?.[1];
    const pkg = slug && slugToPackage[slug];
    if (pkg && c.status_major === "released") byPackage[pkg] = c;
  }
  return Object.fromEntries(
    Object.keys(byPackage)
      .sort()
      .map((p) => [p, byPackage[p]]),
  );
}
