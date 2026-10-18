import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  changedFiles,
  getSourceRef,
  materializeTree,
  resolveCommit,
} from "../../lib/git-source.js";
import { computeDrift, renderDriftMarkdown } from "./drift.js";
import { USWDS_DATA_MAP, renderGolden, writeGolden, type GoldenEntry } from "./render-golden.js";
import { extractClassVocabulary, extractCssClasses } from "./class-vocabulary.js";
import { fetchCompiledCss } from "./compiled-css.js";
import { computeBemExceptions } from "./bem-exceptions.js";
import { extractJsGenerated } from "./js-generated.js";
import { buildLifecycle } from "./lifecycle.js";
import { candidateSpec } from "./candidates.js";
import { LIFECYCLE_FILE } from "../../config.js";
import docs from "../plugin/docs.json" with { type: "json" };

/** Committed reference data lives in `src/validator/data/<ref>/`, regardless of src or dist. */
export const DATA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../src/validator/data",
);

const writeJson = (file: string, data: unknown) =>
  fs.writeFile(file, JSON.stringify(data, null, 2) + "\n");

/** Every SCSS file under the materialized `packages/`, sorted, with repo-relative paths. */
async function readScss(root: string) {
  const entries = await fs.readdir(path.join(root, "packages"), { recursive: true });
  const files = entries.filter((f) => f.endsWith(".scss")).sort();
  return Promise.all(
    files.map(async (f) => ({
      file: path.posix.join("packages", f.split(path.sep).join("/")),
      text: await fs.readFile(path.join(root, "packages", f), "utf8"),
    })),
  );
}

/** Each package's `src/index.js`, the entry point of its USWDS JavaScript. */
async function readPackageJs(root: string) {
  const packages = (await fs.readdir(path.join(root, "packages"))).sort();
  const found = await Promise.all(
    packages.map(async (name) => {
      const file = `packages/${name}/src/index.js`;
      const text = await fs.readFile(path.join(root, file), "utf8").catch(() => null);
      return text === null ? [] : [{ name, file, text }];
    }),
  );
  return found.flat();
}

/** The default golden render of each package: `<pkg>/<pkg>`, else its first render. */
function defaultRenders(golden: Awaited<ReturnType<typeof renderGolden>>) {
  const byPackage: Record<string, string> = {};
  for (const e of golden.index.entries) {
    const html = golden.files.get(`${e.id}.html`)!;
    if (!byPackage[e.package] || e.variant === e.package) byPackage[e.package] = html;
  }
  return byPackage;
}

/**
 * One candidate spec per component package (`candidates/<package>.json`), from all of its golden
 * renders. Page templates aren't components and are skipped.
 */
async function writeCandidates(dir: string, golden: Awaited<ReturnType<typeof renderGolden>>) {
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const packages = [...new Set(golden.index.entries.map((e) => e.package))].filter(
    (p) => p !== "templates",
  );
  for (const pkg of packages.sort()) {
    const renders = golden.index.entries
      .filter((e) => e.package === pkg)
      .map((e) => ({ template: e.template, html: golden.files.get(`${e.id}.html`)! }));
    const spec = await candidateSpec(pkg, renders);
    if (Object.keys(spec.parts).length) await writeJson(path.join(dir, `${pkg}.json`), spec);
  }
}

/** Packages whose candidate spec differs between two refs (added, removed, or changed). */
async function changedCandidates(from: string, to: string, outRoot: string): Promise<string[]> {
  const read = async (ref: string) => {
    const dir = path.join(outRoot, ref, "candidates");
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    return new Map(
      await Promise.all(
        files.map(
          async (f) =>
            [f.replace(/\.json$/, ""), await fs.readFile(path.join(dir, f), "utf8")] as const,
        ),
      ),
    );
  };
  const [a, b] = [await read(from), await read(to)];
  return [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)).sort();
}

/**
 * Generate all reference data for one USWDS ref into `<outRoot>/<ref>/`.
 *
 * @param ref - USWDS git ref; read from `USWDS_SOURCE_ROOT`, so the checkout's branch doesn't
 *   matter.
 * @returns Counts for logging.
 */
export async function generateReference(ref: string, outRoot = DATA_DIR) {
  const tree = await fs.mkdtemp(path.join(tmpdir(), "uswds-tree-"));
  try {
    await materializeTree(ref, ["packages"], tree);
    const commit = await resolveCommit(ref);
    const golden = await renderGolden({ root: tree, ref, commit, dataMap: USWDS_DATA_MAP });
    // Refs are vX.Y.Z tags; the npm package is published as X.Y.Z.
    const compiled = await fetchCompiledCss(ref.replace(/^v/, ""));
    const vocabulary = extractClassVocabulary({
      scss: await readScss(tree),
      html: [...golden.files.values()],
      css: extractCssClasses(compiled.css),
    });
    const classes = {
      ...vocabulary,
      utilitySource: compiled.source,
      bemExceptions: await computeBemExceptions(golden.files, vocabulary.all),
    };

    const jsGenerated = extractJsGenerated({
      packages: await readPackageJs(tree),
      authored: new Set(
        Object.keys(vocabulary.sources).filter((c) => vocabulary.sources[c].includes("golden")),
      ),
      examples: defaultRenders(golden),
    });

    // Lifecycle status lives in uswds-site, which isn't versioned by USWDS ref.
    const slugToPackage = Object.fromEntries(
      Object.entries(docs).map(([pkg, slug]) => [slug, pkg]),
    );
    const lifecycle = buildLifecycle(await fs.readFile(LIFECYCLE_FILE, "utf8"), slugToPackage);

    const dir = path.join(outRoot, ref);
    const written = await writeGolden(path.join(dir, "golden"), golden);
    if (written) {
      await writeJson(path.join(dir, "meta.json"), { ref, commit });
      await writeJson(path.join(dir, "classes.json"), classes);
      await writeJson(path.join(dir, "js-generated.json"), jsGenerated);
      await writeJson(path.join(dir, "lifecycle.json"), lifecycle);
      await writeCandidates(path.join(dir, "candidates"), golden);
    } else {
      console.error(`${ref}: render failures, kept the existing reference files`);
    }
    return {
      renders: golden.index.entries.length,
      failures: golden.index.failures.length,
      classes: classes.all.length,
      utilities: classes.utilities.length,
      unresolved: classes.unresolved.length,
      jsGenerated: Object.keys(jsGenerated.classes).length,
    };
  } finally {
    await fs.rm(tree, { recursive: true, force: true });
  }
}

const readJson = async (file: string) => JSON.parse(await fs.readFile(file, "utf8"));

/** Snapshot of a committed ref, for the drift report. */
async function snapshot(ref: string, outRoot: string) {
  const dir = path.join(outRoot, ref);
  return {
    ref,
    golden: await Promise.all(
      (await readJson(path.join(dir, "golden", "index.json"))).entries.map(
        async (e: GoldenEntry) => ({
          ...e,
          html: await fs.readFile(path.join(dir, "golden", `${e.id}.html`), "utf8"),
        }),
      ),
    ),
    classes: (await readJson(path.join(dir, "classes.json"))).all,
    jsGenerated: Object.keys((await readJson(path.join(dir, "js-generated.json"))).classes),
  };
}

/**
 * Write `<to>/drift.json` and `drift.md`: what changed since `from`, which specs to review, and
 * the golden and mutation suites run against `to`. Both refs' data must already be generated.
 */
export async function writeDrift(from: string, to: string, outRoot = DATA_DIR) {
  const { loadSpecs } = await import("../specs/index.js");
  const { runDriftSuites } = await import("./drift-suites.js");
  const drift = computeDrift({
    from: await snapshot(from, outRoot),
    to: await snapshot(to, outRoot),
    changedFiles: await changedFiles(from, to, "packages"),
    specs: loadSpecs().map((s) => ({
      package: s.package,
      rootClass: Object.values(s.parts)[0].class,
      sources: s.sources,
    })),
    suites: await runDriftSuites(to),
    candidatesChanged: await changedCandidates(from, to, outRoot),
  });
  await writeJson(path.join(outRoot, to, "drift.json"), drift);
  await fs.writeFile(path.join(outRoot, to, "drift.md"), renderDriftMarkdown(drift));
  return drift;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { ref: { type: "string" }, compare: { type: "string" } },
  });
  const ref = values.ref ?? (await getSourceRef());
  const result = await generateReference(ref);
  console.log(
    `${ref}: ${result.renders} golden renders, ${result.failures} failures, ` +
      `${result.classes} classes, ${result.utilities} utilities, ` +
      `${result.unresolved} unresolved selectors, ${result.jsGenerated} JS-generated classes`,
  );
  if (values.compare) {
    const drift = await writeDrift(values.compare, ref);
    console.log(`drift vs ${values.compare}: ${drift.specs.review.length} specs to review`);
  }
  if (result.failures) process.exitCode = 1;
}
