import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { getSourceRef, materializeTree, resolveCommit } from "../../lib/git-source.js";
import { USWDS_DATA_MAP, renderGolden, writeGolden } from "./render-golden.js";
import { extractClassVocabulary, extractCssClasses } from "./class-vocabulary.js";
import { fetchCompiledCss } from "./compiled-css.js";
import { computeBemExceptions } from "./bem-exceptions.js";
import { candidateSpec } from "./candidates.js";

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

    const dir = path.join(outRoot, ref);
    const written = await writeGolden(path.join(dir, "golden"), golden);
    if (written) {
      await writeJson(path.join(dir, "meta.json"), { ref, commit });
      await writeJson(path.join(dir, "classes.json"), classes);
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
    };
  } finally {
    await fs.rm(tree, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { ref: { type: "string" } } });
  const ref = values.ref ?? (await getSourceRef());
  const result = await generateReference(ref);
  console.log(
    `${ref}: ${result.renders} golden renders, ${result.failures} failures, ` +
      `${result.classes} classes, ${result.utilities} utilities, ` +
      `${result.unresolved} unresolved selectors`,
  );
  if (result.failures) process.exitCode = 1;
}
