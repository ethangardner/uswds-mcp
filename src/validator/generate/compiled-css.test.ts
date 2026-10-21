import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCompiledCss } from "./compiled-css.js";

const CSS = ".usa-test{color:red}";
const VERSION = "9.9.9";

/** A gzipped tarball holding `package/dist/css/uswds.css`, like the npm package. */
function makeTarball(dir: string, css: string): Buffer {
  const src = path.join(dir, "src");
  fs.mkdirSync(path.join(src, "package/dist/css"), { recursive: true });
  fs.writeFileSync(path.join(src, "package/dist/css/uswds.css"), css);
  const out = path.join(dir, "pkg.tgz");
  execFileSync("tar", ["-czf", out, "-C", src, "package"]);
  return fs.readFileSync(out);
}

const integrityOf = (bytes: Buffer) =>
  `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

describe("fetchCompiledCss", () => {
  let dir: string;
  let cacheDir: string;
  let tarball: Buffer;
  let fetchMock: ReturnType<typeof vi.fn>;

  /** Stubs the registry: metadata advertises `integrity`, the tarball URL serves `body`. */
  function stubRegistry(integrity: string, body: Buffer = tarball) {
    fetchMock = vi.fn(async (url: string) =>
      url.endsWith(`/${VERSION}`)
        ? Response.json({ dist: { tarball: "https://registry.test/pkg.tgz", integrity } })
        : new Response(new Uint8Array(body)),
    );
    vi.stubGlobal("fetch", fetchMock);
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(tmpdir(), "compiled-css-test-"));
    cacheDir = path.join(dir, "cache");
    tarball = makeTarball(dir, CSS);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("downloads, verifies and caches on a cold cache", async () => {
    stubRegistry(integrityOf(tarball));

    const result = await fetchCompiledCss(VERSION, cacheDir);

    expect(result.css).toBe(CSS);
    expect(result.source).toEqual({
      package: "@uswds/uswds",
      version: VERSION,
      integrity: integrityOf(tarball),
    });
    expect(fs.readFileSync(path.join(cacheDir, `uswds-${VERSION}.tgz.integrity`), "utf8")).toBe(
      integrityOf(tarball),
    );
  });

  it("uses a cache entry whose hash matches without touching the network", async () => {
    stubRegistry(integrityOf(tarball));
    await fetchCompiledCss(VERSION, cacheDir);
    fetchMock.mockClear();

    const result = await fetchCompiledCss(VERSION, cacheDir);

    expect(result.css).toBe(CSS);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("re-downloads when the cached tarball no longer matches its hash", async () => {
    stubRegistry(integrityOf(tarball));
    await fetchCompiledCss(VERSION, cacheDir);
    fs.writeFileSync(path.join(cacheDir, `uswds-${VERSION}.tgz`), "corrupted");
    fetchMock.mockClear();

    const result = await fetchCompiledCss(VERSION, cacheDir);

    expect(result.css).toBe(CSS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails and caches nothing when the download doesn't match the registry hash", async () => {
    stubRegistry(integrityOf(Buffer.from("something else")));

    await expect(fetchCompiledCss(VERSION, cacheDir)).rejects.toThrow(
      /doesn't match its integrity/,
    );
    expect(fs.existsSync(cacheDir)).toBe(false);
  });

  it.each([
    { name: "metadata", status: 404, pattern: /HTTP 404/ },
    { name: "tarball", status: 500, pattern: /HTTP 500/ },
  ])("fails on a bad $name response", async ({ name, status, pattern }) => {
    stubRegistry(integrityOf(tarball));
    const ok = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string) =>
      (name === "metadata") === url.endsWith(`/${VERSION}`)
        ? new Response("", { status })
        : ok(url),
    );

    await expect(fetchCompiledCss(VERSION, cacheDir)).rejects.toThrow(pattern);
  });
});
