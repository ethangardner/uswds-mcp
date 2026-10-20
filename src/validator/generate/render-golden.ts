import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

// twig and lodash.merge are CommonJS devDependencies without bundled types; the generator is
// the only code that loads them.
const require = createRequire(import.meta.url);
const Twig = require("twig");
const merge: (target: object, ...sources: object[]) => object = require("lodash.merge");
Twig.cache(false);

export interface GoldenEntry {
  /** `<package>/<variant>`; the golden file is `golden/<id>.html`. */
  id: string;
  package: string;
  template: string;
  contentFile: string | null;
  variant: string;
  /** "page" when the render is a whole page (`<html>` or, as USWDS page templates render, `<body>`). */
  kind: "page" | "fragment";
  sha256: string;
}

export interface GoldenIndex {
  ref: string;
  commit: string;
  entries: GoldenEntry[];
  failures: Array<{ template: string; contentFile: string | null; error: string }>;
}

export interface GoldenResult {
  index: GoldenIndex;
  /** Golden HTML keyed by path relative to `golden/`. */
  files: Map<string, string>;
}

/** How to handle a data file that doesn't follow the `<name>[~|--<variant>].json` convention. */
export type DataMapping = { template: string } | { ignore: string };

/**
 * Data files at v3.14.0 that Storybook imports by hand instead of by naming convention
 * (ADR 0001, "Unpaired data files"). Mapped files render on their own, without a base merge,
 * because that's how their stories use them.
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

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === "test" ? [] : walk(p);
      return [p];
    }),
  );
  return nested.flat();
}

/** Keep diffs stable without moving anything a rule could report a position on. */
function normalize(html: string): string {
  const lines = html.split("\n").map((l) => l.trimEnd());
  return (
    lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Partials only render through the templates that include them: `_name.twig` files and anything
 * under an `_includes/` directory, which USWDS uses for fragments of a parent template.
 */
const isPartial = (rel: string) =>
  path.posix.basename(rel).startsWith("_") || rel.split("/").includes("_includes");

/** Code-unit comparison; `localeCompare` orders punctuation and case by the host's ICU data. */
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Data files paired with `template` by naming convention, in its directory or `content/`.
 * `base` is the template's own `<name>.json` beside the variant, or null for the base itself.
 * Taking it from the paired template name keeps names that contain `--` (such as
 * `usa-table--scrollable~compact`) from resolving to the wrong base.
 */
function conventionalData(
  template: string,
  dataFiles: string[],
): Array<{ d: string; base: string | null }> {
  const name = path.posix.basename(template, ".twig");
  const dirs = [
    path.posix.dirname(template),
    path.posix.join(path.posix.dirname(template), "content"),
  ];
  return dataFiles.flatMap((d) => {
    const stem = path.posix.basename(d, ".json");
    const paired = stem === name || stem.startsWith(`${name}~`) || stem.startsWith(`${name}--`);
    if (!paired || !dirs.includes(path.posix.dirname(d))) return [];
    return [
      { d, base: stem === name ? null : path.posix.join(path.posix.dirname(d), `${name}.json`) },
    ];
  });
}

/**
 * Render every non-partial, non-test Twig template under `<root>/packages` with each of its data
 * variants, the way USWDS's own Storybook build does.
 *
 * Variants named `<name>~<v>.json` or `<name>--<v>.json` are deep-merged over `<name>.json`
 * (lodash.merge, as uswds `webpack.twig.config.js` does). A template with no data renders once
 * with `{}`. Render errors are collected in `index.failures`, never dropped.
 *
 * @param options.root - A materialized USWDS tree (containing `packages/`).
 * @param options.dataMap - Explicit handling for data files outside the naming convention.
 * @returns The index and the golden files; nothing is written to disk.
 * @throws If a data file is neither paired by convention nor listed in `dataMap`, or if a
 *   `dataMap` key isn't a data file or its `template` isn't a rendered template, so new upstream
 *   variants and renames are noticed instead of silently dropped.
 */
export async function renderGolden(options: {
  root: string;
  ref: string;
  commit: string;
  dataMap: Record<string, DataMapping>;
}): Promise<GoldenResult> {
  const { root, ref, commit, dataMap } = options;
  const packagesDir = path.join(root, "packages");
  const all = (await walk(packagesDir)).map((f) =>
    path.relative(root, f).split(path.sep).join("/"),
  );
  const templates = all.filter((f) => f.endsWith(".twig") && !isPartial(f)).sort();
  const dataFiles = all.filter(
    (f) => f.endsWith(".json") && /^packages\/(templates\/|[^/]+\/src\/)/.test(f),
  );
  const readJson = async (rel: string) =>
    JSON.parse(await fs.readFile(path.join(root, rel), "utf8"));

  const staleMap = Object.entries(dataMap).flatMap(([d, m]) => [
    ...(dataFiles.includes(d) ? [] : [`${d} (not a data file)`]),
    ...("template" in m && !templates.includes(m.template)
      ? [`${d} (template ${m.template} not found)`]
      : []),
  ]);
  if (staleMap.length) {
    throw new Error(`Data map entries that match nothing upstream: ${staleMap.join(", ")}`);
  }

  interface Case {
    template: string;
    contentFile: string | null;
    /** Data file merged beneath `contentFile`; null renders the file on its own. */
    baseFile: string | null;
  }
  const cases = templates.flatMap((template): Case[] => {
    const conventional = conventionalData(template, dataFiles).map(({ d, base }) => ({
      template,
      contentFile: d,
      baseFile: base && dataFiles.includes(base) ? base : null,
    }));
    const mapped = Object.entries(dataMap)
      .filter(([, m]) => "template" in m && m.template === template)
      .map(([d]) => ({ template, contentFile: d, baseFile: null }));
    const all = [...conventional, ...mapped];
    return all.length ? all : [{ template, contentFile: null, baseFile: null }];
  });

  const used = new Set(cases.map((c) => c.contentFile));
  const unpaired = dataFiles.filter((d) => !used.has(d) && !dataMap[d]).sort();
  if (unpaired.length) {
    throw new Error(
      `Data files neither paired by name nor in the data map: ${unpaired.join(", ")}`,
    );
  }

  const namespaces = { components: packagesDir, templates: path.join(packagesDir, "templates") };
  const index: GoldenIndex = { ref, commit, entries: [], failures: [] };
  const files = new Map<string, string>();
  for (const { template, contentFile, baseFile } of cases) {
    const variant = contentFile
      ? path.posix.basename(contentFile, ".json")
      : path.posix.basename(template, ".twig");
    try {
      let data = contentFile ? await readJson(contentFile) : {};
      if (baseFile) data = merge(await readJson(baseFile), data);
      const twig = Twig.twig({
        path: path.join(root, template),
        namespaces,
        async: false,
        rethrow: true,
      });
      const html = normalize(twig.render(data));
      const pkg = template.split("/")[1];
      const id = `${pkg}/${variant}`;
      files.set(`${id}.html`, html);
      const kind = /<(html|body)[\s>]/i.test(html) ? "page" : "fragment";
      index.entries.push({
        id,
        package: pkg,
        template,
        contentFile,
        variant,
        kind,
        sha256: sha256(html),
      });
    } catch (err) {
      index.failures.push({ template, contentFile, error: String((err as Error).message ?? err) });
    }
  }
  index.entries.sort((a, b) => byCodeUnit(a.id, b.id));
  return { index, files };
}

/**
 * Write a {@link GoldenResult} to `<outDir>/`, replacing what was there.
 *
 * @returns false, leaving `outDir` untouched, when any template failed to render: a partial
 *   write would delete the committed golden for every template that now fails.
 */
export async function writeGolden(
  outDir: string,
  { index, files }: GoldenResult,
): Promise<boolean> {
  if (index.failures.length) return false;
  await fs.rm(outDir, { recursive: true, force: true });
  for (const [rel, html] of files) {
    await fs.mkdir(path.dirname(path.join(outDir, rel)), { recursive: true });
    await fs.writeFile(path.join(outDir, rel), html);
  }
  await fs.writeFile(path.join(outDir, "index.json"), JSON.stringify(index, null, 2) + "\n");
  return true;
}
