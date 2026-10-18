// Claude Code PostToolUse hook for the validator-in-the-loop eval run: the same hook as
// docs/validator/claude-code-hook.md (dist/cli/claude-hook.js), but after 3 failing validations
// of a file it lets the agent continue, so a run ends "clean or 3 iterations". Counts are kept
// in the run's directory (.uswds-hook-runs.json) and copied into samples-validated/index.json.
import fs from "node:fs";
import path from "node:path";
import { hook } from "../../dist/cli/claude-hook.js";

const MAX_FAILURES = 3;
let input = "";
for await (const chunk of process.stdin) input += chunk;
const file = JSON.parse(input || "{}")?.tool_input?.file_path;
const countsFile = path.join(process.cwd(), ".uswds-hook-runs.json");
const counts = fs.existsSync(countsFile) ? JSON.parse(fs.readFileSync(countsFile, "utf8")) : {};
const key = file ? path.basename(file) : "";
const entry = (counts[key] ??= { runs: 0, failures: 0 });

entry.runs++;
const code = entry.failures >= MAX_FAILURES ? 0 : await hook(input, process);
if (code === 2) entry.failures++;
fs.writeFileSync(countsFile, JSON.stringify(counts));
process.exitCode = code;
