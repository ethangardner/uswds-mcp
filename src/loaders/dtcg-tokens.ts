import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { glob } from "glob";
import type { DtcgToken } from "../types.js";

interface RawToken {
  $value: unknown;
  $type?: string;
  $description?: string;
  $extensions?: { uswds?: Record<string, string> };
}

type RawGroup = { $type?: string } & Record<string, unknown>;

/** A raw token with its effective type and the file that defined it. */
type FlatToken = RawToken & { type?: string; file: string };

const ALIAS = /^\{([^}]+)\}$/;

/** The path a `$value` like `{color.primary}` references, or undefined for a literal. */
const aliasTarget = (value: unknown) =>
  typeof value === "string" ? ALIAS.exec(value)?.[1] : undefined;

/**
 * Collects every token under `group` into `out`, keyed by dot path.
 *
 * @param group - A DTCG group or file root.
 * @param prefix - Path segments leading to `group`.
 * @param inheritedType - The nearest ancestor `$type`, which DTCG children inherit.
 * @param file - The file `group` came from, for error messages.
 * @throws If a path is already in `out` from another file.
 */
function flatten(
  group: RawGroup,
  prefix: string[],
  inheritedType: string | undefined,
  file: string,
  out: Map<string, FlatToken>,
): void {
  const type = group.$type ?? inheritedType;
  for (const [key, child] of Object.entries(group)) {
    if (key.startsWith("$") || typeof child !== "object" || child === null) continue;
    const childPath = [...prefix, key];
    if (!("$value" in child)) {
      flatten(child as RawGroup, childPath, type, file, out);
      continue;
    }
    const tokenPath = childPath.join(".");
    const existing = out.get(tokenPath);
    if (existing) {
      throw new Error(`${tokenPath} is defined in both ${existing.file} and ${file}`);
    }
    const token = child as RawToken;
    out.set(tokenPath, { ...token, type: token.$type ?? type, file });
  }
}

/**
 * Reads and parses one token file.
 *
 * @throws If the file isn't valid JSON; the message names the file.
 */
async function readJson(tokensDir: string, file: string): Promise<RawGroup> {
  const text = await readFile(path.join(tokensDir, file), "utf-8");
  try {
    return JSON.parse(text) as RawGroup;
  } catch (err) {
    throw new Error(`${file}: ${String(err)}`, { cause: err });
  }
}

/**
 * Loads a DTCG token package into a flat map, resolving aliases.
 *
 * @param root - The package root; tokens are read from `<root>/tokens/**\/*.json`.
 *   Pass `undefined` when no package is configured.
 * @returns Tokens keyed by dot path, or `null` when `root` is undefined.
 * @throws If `<root>/tokens` doesn't exist, a file isn't valid JSON, two files define the
 *   same path, or an alias (including one inside a composite value) has no target or forms
 *   a cycle. Any of these means the package itself is invalid, so no partial set is returned.
 */
export async function loadDtcgTokens(
  root: string | undefined,
): Promise<Map<string, DtcgToken> | null> {
  if (root === undefined) return null;

  const tokensDir = path.join(root, "tokens");
  const isDir = await stat(tokensDir).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (!isDir) throw new Error(`DTCG tokens directory not found: ${tokensDir}`);

  const raw = new Map<string, FlatToken>();
  for (const file of (await glob("**/*.json", { cwd: tokensDir })).sort()) {
    flatten(await readJson(tokensDir, file), [], undefined, file, raw);
  }

  /**
   * Replaces every alias in `value` with its target's resolved value, recursing into
   * composite objects and arrays.
   *
   * @param value - A `$value`, or part of one.
   * @param owner - The token being resolved, named in errors.
   * @param seen - Paths already followed on this chain, to detect cycles.
   * @throws On an alias with no target, or a cycle.
   */
  const resolve = (value: unknown, owner: string, seen: string[]): unknown => {
    const target = aliasTarget(value);
    if (target !== undefined) {
      if (seen.includes(target)) throw new Error(`alias cycle: ${[...seen, target].join(" → ")}`);
      const next = raw.get(target);
      if (!next) throw new Error(`${owner}: alias ${String(value)} has no target`);
      return resolve(next.$value, target, [...seen, target]);
    }
    if (Array.isArray(value)) return value.map((v) => resolve(v, owner, seen));
    if (typeof value === "object" && value !== null) {
      return Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, resolve(v, owner, seen)]),
      );
    }
    return value;
  };

  const tokens = new Map<string, DtcgToken>();
  for (const [tokenPath, token] of raw) {
    const ext = token.$extensions?.uswds ?? {};
    tokens.set(tokenPath, {
      path: tokenPath,
      type: token.type,
      tier: ext.tier,
      value: resolve(token.$value, tokenPath, [tokenPath]),
      aliasOf: aliasTarget(token.$value),
      description: token.$description,
      sassVariable: ext.sassVariable,
      sassKey: ext.sassKey,
      formula: ext.formula,
    });
  }
  return tokens;
}
