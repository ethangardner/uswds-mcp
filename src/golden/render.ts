import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

// twig is CommonJS and ships no types.
const require = createRequire(import.meta.url);
const Twig = require("twig");
// Renders are cached by the caller per commit; twig's own template cache would only hold stale
// trees across commits.
Twig.cache(false);

/** How to handle a data file that doesn't follow the `<name>[~|--<variant>].json` convention. */
export type DataMapping = { template: string } | { ignore: string };

/** One render: a template with one of its data files, or with none. */
export interface RenderCase {
  /** `<package>/<variant>`. */
  id: string;
  package: string;
  /** Named after the data file, or the template when it has none, e.g. `usa-accordion~bordered`. */
  variant: string;
  template: string;
  contentFile: string | null;
  /** Data file merged beneath `contentFile`; null renders `contentFile` on its own. */
  baseFile: string | null;
}

/** What a tree renders, and what it couldn't place. */
export interface RenderPlan {
  cases: RenderCase[];
  /**
   * Data files nothing pairs with, data map entries that match nothing, and ids two templates
   * claim (those cases are left out). Empty when the data map fits the tree.
   */
  problems: string[];
}

/**
 * Data files at v3.14.0 that Storybook imports by hand instead of by naming convention.
 * Mapped files render on their own, without a base merge, because that's how their stories
 * use them.
 */
export const USWDS_DATA_MAP: Record<string, DataMapping> = {
  "packages/usa-alert/src/content/test-usa-alert-content.json": {
    ignore: "Fixture for the test-patterns templates, which aren't rendered",
  },
  "packages/usa-header/src/usa-header--extended/usa-header--extended-megamenu.json": {
    template: "packages/usa-header/src/usa-header--extended/usa-header--extended.twig",
  },
  ...Object.fromEntries(
    ["alphanumeric", "phone", "ssn", "zip"].map((mask) => [
      `packages/usa-input-mask/src/content/usa-input-mask-${mask}.json`,
      { template: "packages/usa-input-mask/src/usa-input-mask.twig" },
    ]),
  ),
  "packages/usa-nav/src/usa-nav.json": { ignore: "Not imported by any story or template" },
};

/**
 * Every file and directory under `<root>/packages`, as POSIX paths relative to `root`. Anything
 * inside a directory named `test` is dropped at any depth: USWDS keeps its test-only templates
 * and fixtures there, and they must not be rendered as components.
 */
async function listPackages(root: string): Promise<string[]> {
  const entries = await fs.readdir(path.join(root, "packages"), { recursive: true });
  return entries
    .map((p) => `packages/${p.split(path.sep).join("/")}`)
    .filter((p) => !p.split("/").includes("test"));
}

/**
 * Storybook-only state demos: elements whose class shows a button in a state (`usa-button--hover`,
 * `--active`, `--focus`, or USWDS's `.usa-focus` utility on a `.usa-button`) a real page's button
 * is never in — it's the browser, not a class, that drives these. Stripped whole, not just the
 * class, since a tool description tells agents to keep classes as rendered: leaving the class
 * behind would still hand an agent a stray hover/active/focus button to copy. The element's own
 * indentation goes with it. A same-tag element nested inside a state element would end the match
 * at its inner closing tag; no USWDS template does that today.
 */
const STORYBOOK_STATE_ELEMENT =
  /[ \t]*<(\w+)\b(?=[^>]*\bclass="(?:[^"]*\s)?usa-button(?:\s|"))(?=[^>]*\bclass="(?:[^"]*\s)?(?:usa-button--(?:hover|active|focus)|usa-focus)(?:\s|"))[^>]*>[\s\S]*?<\/\1>\n*/g;

/**
 * Trim trailing whitespace, collapse blank-line runs, and drop the render's leading and trailing
 * blank lines and the first line's indentation, so the markup reads as authored.
 */
function normalize(html: string): string {
  const trimmed = html
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n");
  return trimmed.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Deep-merge `over` onto `base`: objects merge by key, so a variant can override one field and
 * keep the rest; anything else, arrays included, takes `over`. Arrays are replaced because
 * USWDS's Storybook stories pass a variant's lists whole (`usa-step-indicator~short` has 3
 * steps, not the base's 5 with 3 overridden). Neither input is mutated.
 *
 * Only for parsed JSON: a `__proto__` key would set the copy's prototype instead of a field.
 * USWDS content has none.
 */
function mergeJson(base: unknown, over: unknown): unknown {
  if (!isRecord(base) || !isRecord(over)) return over;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = mergeJson(out[k], v);
  return out;
}

/**
 * Partials only render through the templates that include them. That is any path segment
 * starting with `_`: `_name.twig` files, `_includes/` fragment directories, and packages such
 * as `_usa-password` that page templates include. Their data files belong to the includer.
 */
const isPartial = (rel: string) => rel.split("/").some((s) => s.startsWith("_"));

/** Code-unit comparison; `localeCompare` orders punctuation and case by the host's ICU data. */
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Cases for the data files paired with `template` by naming convention, in its directory or
 * `content/`. A variant's base is the template's own `<name>.json` beside it, when one exists.
 * Taking the base from the paired template name keeps names that contain `--` (such as
 * `usa-table--scrollable~compact`) from resolving to the wrong base.
 */
function conventionalCases(
  template: string,
  dataFiles: string[],
): Omit<RenderCase, "id" | "package" | "variant">[] {
  const name = path.posix.basename(template, ".twig");
  const dir = path.posix.dirname(template);
  const dirs = [dir, path.posix.join(dir, "content")];
  const isPaired = (stem: string) =>
    stem === name || stem.startsWith(`${name}~`) || stem.startsWith(`${name}--`);
  return dataFiles
    .filter(
      (d) => dirs.includes(path.posix.dirname(d)) && isPaired(path.posix.basename(d, ".json")),
    )
    .map((contentFile) => {
      const base = path.posix.join(path.posix.dirname(contentFile), `${name}.json`);
      const hasBase = base !== contentFile && dataFiles.includes(base);
      return { template, contentFile, baseFile: hasBase ? base : null };
    });
}

/** Name a case: `<package>/<variant>`, the variant named after its data file. */
function identify(c: Omit<RenderCase, "id" | "package" | "variant">): RenderCase {
  const pkg = c.template.split("/")[1];
  const variant = c.contentFile
    ? path.posix.basename(c.contentFile, ".json")
    : path.posix.basename(c.template, ".twig");
  return { id: `${pkg}/${variant}`, package: pkg, variant, ...c };
}

/** Data map entries whose file isn't a data file, or whose template isn't a rendered template. */
function staleMapEntries(
  dataMap: Record<string, DataMapping>,
  dataFiles: string[],
  templates: string[],
): string[] {
  return Object.entries(dataMap).flatMap(([dataFile, mapping]) => [
    ...(dataFiles.includes(dataFile) ? [] : [`${dataFile}: in the data map but not a data file`]),
    ...("template" in mapping && !templates.includes(mapping.template)
      ? [`${dataFile}: mapped to ${mapping.template}, which isn't a rendered template`]
      : []),
  ]);
}

/**
 * Plan every render of a USWDS tree: each non-partial, non-test Twig template under
 * `<root>/packages` with each of its data variants, the way USWDS's own Storybook build pairs
 * them. Variants named `<name>~<v>.json` or `<name>--<v>.json` merge over `<name>.json` (see
 * {@link mergeJson}); a template with no data renders once with `{}`. Data files the map ignores
 * never render, even when their name pairs them with a template.
 *
 * Nothing here throws on a tree the data map doesn't fit, so a new USWDS release degrades the
 * tool instead of breaking it: what can't be placed is left out and listed in `problems`.
 *
 * @param root - A materialized USWDS tree (containing `packages/`).
 * @param dataMap - Explicit handling for data files outside the naming convention.
 */
export async function planRenders(
  root: string,
  dataMap: Record<string, DataMapping> = USWDS_DATA_MAP,
): Promise<RenderPlan> {
  const sourceFiles = (await listPackages(root)).filter((f) => !isPartial(f));
  const templates = sourceFiles.filter((f) => f.endsWith(".twig")).sort(byCodeUnit);
  const dataFiles = sourceFiles.filter(
    (f) => f.endsWith(".json") && /^packages\/(templates\/|[^/]+\/src\/)/.test(f),
  );
  const pairable = dataFiles.filter((d) => !(dataMap[d] && "ignore" in dataMap[d]));
  const planned = templates.flatMap((template) => {
    const mapped = Object.entries(dataMap)
      .filter(([, m]) => "template" in m && m.template === template)
      .map(([contentFile]) => ({ template, contentFile, baseFile: null }));
    const paired = [...conventionalCases(template, pairable), ...mapped];
    return (paired.length ? paired : [{ template, contentFile: null, baseFile: null }]).map(
      identify,
    );
  });

  const used = new Set(planned.map((c) => c.contentFile));
  const unpaired = dataFiles
    .filter((d) => !used.has(d) && !dataMap[d])
    .map((d) => `${d}: neither paired by name nor in the data map`);
  const owners = new Map<string, string[]>();
  for (const { id, template } of planned) owners.set(id, [...(owners.get(id) ?? []), template]);
  const clashing = [...owners].filter(([, templates]) => templates.length > 1);
  const clashes = clashing.map(
    ([id, templates]) => `${id}: claimed by more than one template (${templates.join(", ")})`,
  );
  const clashIds = new Set(clashing.map(([id]) => id));

  return {
    cases: planned.filter((c) => !clashIds.has(c.id)).sort((a, b) => byCodeUnit(a.id, b.id)),
    problems: [...staleMapEntries(dataMap, dataFiles, templates), ...unpaired.sort(), ...clashes],
  };
}

/**
 * Render one planned case with USWDS's `@components` and `@templates` namespaces.
 *
 * @param root - The tree the case was planned from.
 * @returns The normalized markup.
 * @throws If a data file can't be read or parsed, or twig fails to render; the error names the
 *   template relative to `root`.
 */
export async function renderCase(root: string, c: RenderCase): Promise<string> {
  const readJson = async (rel: string) =>
    JSON.parse(await fs.readFile(path.join(root, rel), "utf8"));
  try {
    let data = c.contentFile ? await readJson(c.contentFile) : {};
    if (c.baseFile) data = mergeJson(await readJson(c.baseFile), data);
    const template = Twig.twig({
      path: path.join(root, c.template),
      namespaces: {
        components: path.join(root, "packages"),
        templates: path.join(root, "packages/templates"),
      },
      async: false,
      rethrow: true,
    });
    const rendered = template.render(data).replace(STORYBOOK_STATE_ELEMENT, "");
    return normalize(rendered);
  } catch (err) {
    // Twig and fs messages carry absolute paths; callers pass messages on to agents.
    throw new Error(`${c.template} (${c.contentFile ?? "no data"}) failed to render.`, {
      cause: err,
    });
  }
}
