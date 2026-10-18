#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { main } from "./uswds-validate.js";

/** Files the validator understands: HTML, and JS/TS that may hold Lit templates. */
const VALIDATED = /\.(html?|[cm]?[jt]s)$/i;

const FEEDBACK =
  "Fix these USWDS markup errors. Each message says what to write instead; `expected` in " +
  "`uswds-validate --reporter json` shows the full markup.\n";

/**
 * A Claude Code PostToolUse hook for Write|Edit: validate the written file with uswds-validate.
 *
 * Exit codes follow the Claude Code hook contract: 0 lets the agent continue; 2 shows stderr to
 * Claude after the tool ran, so it can fix the markup; any other code is a non-blocking hook
 * error shown to the user. Files the validator doesn't handle, and payloads without a file
 * path, exit 0.
 *
 * @param payload - The hook's stdin: JSON with `tool_input.file_path`.
 * @param io - Where to write feedback.
 * @returns The exit code.
 */
export async function hook(
  payload: string,
  io: { stderr: { write(s: string): unknown } },
): Promise<number> {
  let file: unknown;
  try {
    file = JSON.parse(payload)?.tool_input?.file_path;
  } catch {
    return 0;
  }
  if (typeof file !== "string" || !VALIDATED.test(file)) return 0;

  let output = "";
  const sink = { write: (s: string) => void (output += s) };
  const code = await main([file], {
    stdin: Readable.from([]),
    stdout: sink,
    stderr: sink,
    env: {},
  });
  if (code === 0) return 0;
  io.stderr.write(code === 1 ? FEEDBACK + output : output);
  return code === 1 ? 2 : 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  process.exitCode = await hook(input, process);
}
