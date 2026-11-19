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
 */
function flatten(
  group: RawGroup,
  prefix: string[],
  inheritedType: string | undefined,
  out: Map<string, RawToken & { type?: string }>,
): void {
  const type = group.$type ?? inheritedType;
  for (const [key, child] of Object.entries(group)) {
    if (key.startsWith("$") || typeof child !== "object" || child === null) continue;
    const childPath = [...prefix, key];
    if ("$value" in child) {
      const token = child as RawToken;
      out.set(childPath.join("."), { ...token, type: token.$type ?? type });
      continue;
    }
    flatten(child as RawGroup, childPath, type, out);
  }
}

/**
 * Loads a DTCG token package into a flat map, resolving aliases.
 *
 * @param root - The package root; tokens are read from `<root>/tokens/**\/*.json`.
 *   Pass `undefined` when no package is configured.
 * @returns Tokens keyed by dot path, or `null` when `root` is undefined.
 * @throws If `<root>/tokens` doesn't exist, or an alias has no target or forms a cycle.
 *   A broken reference means the package itself is invalid, so no partial set is returned.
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

  const raw = new Map<string, RawToken & { type?: string }>();
  for (const file of (await glob("**/*.json", { cwd: tokensDir })).sort()) {
    const json = JSON.parse(await readFile(path.join(tokensDir, file), "utf-8")) as RawGroup;
    flatten(json, [], undefined, raw);
  }

  const resolve = (tokenPath: string, seen: string[]): unknown => {
    const value = raw.get(tokenPath)!.$value;
    const target = aliasTarget(value);
    if (target === undefined) return value;
    if (seen.includes(target)) throw new Error(`alias cycle: ${[...seen, target].join(" → ")}`);
    if (!raw.has(target)) throw new Error(`${tokenPath}: alias ${String(value)} has no target`);
    return resolve(target, [...seen, target]);
  };

  const tokens = new Map<string, DtcgToken>();
  for (const [tokenPath, token] of raw) {
    const ext = token.$extensions?.uswds ?? {};
    tokens.set(tokenPath, {
      path: tokenPath,
      type: token.type,
      tier: ext.tier,
      value: resolve(tokenPath, [tokenPath]),
      aliasOf: aliasTarget(token.$value),
      description: token.$description,
      sassVariable: ext.sassVariable,
      sassKey: ext.sassKey,
      formula: ext.formula,
    });
  }
  return tokens;
}
