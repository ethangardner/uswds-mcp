import { getSourceRef, listSourceFiles, readSourceFile } from "./git-source.js";
import { memo } from "./memo.js";

const SETTINGS_DIR = "packages/uswds-core/src/styles/settings";

const DEFAULT_DECLARATION = /^\$([\w-]+):\s*([^;]+?)\s*!default;/gm;

/**
 * Reads every `$name: value !default;` declaration in a Sass file.
 *
 * @param scss - The file's text.
 * @returns Values keyed by variable (with its `$`), as written: quotes kept, maps verbatim.
 */
export function parseSettingDefaults(scss: string): Map<string, string> {
  return new Map([...scss.matchAll(DEFAULT_DECLARATION)].map((m) => [`$${m[1]}`, m[2]]));
}

const cache = new Map<string, Promise<Map<string, string>>>();

/**
 * The default of every USWDS setting, read from uswds-core's `_settings-*.scss` at the
 * active source ref. This is what `@use "uswds" with (...)` compiles against, and it
 * includes settings the uswds-site settings data doesn't document.
 *
 * @returns Defaults keyed by variable; cached per ref.
 * @throws If the USWDS source checkout can't be read.
 */
export async function loadSettingDefaults(): Promise<Map<string, string>> {
  const ref = await getSourceRef();
  return memo(cache, ref, async () => {
    const files = (await listSourceFiles(SETTINGS_DIR)).filter((f) => f.endsWith(".scss"));
    const parsed = await Promise.all(
      files.map(async (f) => parseSettingDefaults(await readSourceFile(f))),
    );
    return new Map(parsed.flatMap((m) => [...m]));
  });
}
