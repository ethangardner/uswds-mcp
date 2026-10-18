import { Readable } from "node:stream";
import { main, type Io } from "../../cli/uswds-validate.js";
import { validate as realValidate } from "../index.js";

/**
 * Run the uswds-validate CLI in-process and capture its streams.
 *
 * @param argv Command-line arguments.
 * @param options.stdin Text for stdin, or the raw chunks, to exercise input split across reads.
 * @param options.validate Replaces the real validator, to count or alter its calls.
 */
export async function runCli(
  argv: string[],
  {
    stdin = "",
    validate = realValidate,
  }: { stdin?: string | Buffer[]; validate?: typeof realValidate } = {},
) {
  let stdout = "";
  let stderr = "";
  const io: Io = {
    stdin: Readable.from(typeof stdin === "string" ? [stdin] : stdin),
    stdout: { write: (s: string) => void (stdout += s), isTTY: false },
    stderr: { write: (s: string) => void (stderr += s) },
    env: {},
  };
  const code = await main(argv, io, validate);
  return { code, stdout, stderr };
}
