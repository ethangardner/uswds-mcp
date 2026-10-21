import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const PACKAGE = "@uswds/uswds";
const CSS_PATH = "package/dist/css/uswds.css";

/** Verified tarballs are cached here, so regenerating (and the drift test) works offline. */
const CACHE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../node_modules/.cache/uswds-mcp",
);

/** Check bytes against an npm `dist.integrity` string (`sha512-<base64>`). */
function matchesIntegrity(bytes: Buffer, integrity: string): boolean {
  const [algorithm, expected] = integrity.split("-", 2);
  return createHash(algorithm).update(bytes).digest("base64") === expected;
}

/**
 * Fetch the package tarball and the integrity hash the registry advertises for it. The hash
 * comes from the registry metadata, not the tarball response, so callers must still verify
 * the bytes against it.
 *
 * @param version - A published version without the `v`.
 * @throws If the registry metadata or the tarball request returns a non-2xx status.
 */
async function download(version: string): Promise<{ tarball: Buffer; integrity: string }> {
  const metaRes = await fetch(`https://registry.npmjs.org/${PACKAGE}/${version}`);
  if (!metaRes.ok) throw new Error(`npm registry: ${PACKAGE}@${version} → HTTP ${metaRes.status}`);
  const { dist } = (await metaRes.json()) as { dist: { tarball: string; integrity: string } };
  const res = await fetch(dist.tarball);
  if (!res.ok) throw new Error(`Downloading ${dist.tarball} → HTTP ${res.status}`);
  return { tarball: Buffer.from(await res.arrayBuffer()), integrity: dist.integrity };
}

/**
 * The published compiled CSS (`dist/css/uswds.css`) of `@uswds/uswds` at `version`. This is
 * ground truth for which classes exist under default theme settings.
 *
 * The npm tarball is verified against the registry's `dist.integrity` hash before use, and
 * cached under `node_modules/.cache/uswds-mcp/` with that hash.
 *
 * @param version - A published version without the `v`, e.g. `3.14.0`.
 * @param cacheDir - Where verified tarballs are cached; overridable so tests stay isolated.
 * @throws If the download fails or the tarball doesn't match its integrity hash.
 */
export async function fetchCompiledCss(
  version: string,
  cacheDir: string = CACHE_DIR,
): Promise<{ css: string; source: { package: string; version: string; integrity: string } }> {
  const cached = path.join(cacheDir, `uswds-${version}.tgz`);
  const cachedIntegrity = await fs.readFile(`${cached}.integrity`, "utf8").catch(() => null);
  let tarball: Buffer | null = cachedIntegrity ? await fs.readFile(cached).catch(() => null) : null;
  let integrity = cachedIntegrity ?? "";
  if (!tarball || !matchesIntegrity(tarball, integrity)) {
    ({ tarball, integrity } = await download(version));
    if (!matchesIntegrity(tarball, integrity)) {
      throw new Error(`${PACKAGE}@${version} tarball doesn't match its integrity ${integrity}`);
    }
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(cached, tarball);
    await fs.writeFile(`${cached}.integrity`, integrity);
  }

  const dir = await fs.mkdtemp(path.join(tmpdir(), "uswds-css-"));
  try {
    await execFileAsync("tar", ["-xzf", cached, "-C", dir, CSS_PATH]);
    const css = await fs.readFile(path.join(dir, CSS_PATH), "utf8");
    return { css, source: { package: PACKAGE, version, integrity } };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
