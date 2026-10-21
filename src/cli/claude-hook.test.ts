import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdirSync, mkdtempSync } from "node:fs";
import { writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { hook } from "./claude-hook.js";

const dir = mkdtempSync(path.join(tmpdir(), "claude-hook-"));
const at = (f: string) => path.join(dir, f);

beforeAll(async () => {
  await writeFile(at("bad.html"), '<h4 class="usa-alert__header">x</h4>\n');
  await writeFile(at("good.html"), '<p class="usa-intro">x</p>\n');
  await writeFile(at("thing.ts"), 'import { html } from "lit";\nhtml`<p class="usa-zzz"></p>`;\n');
  await writeFile(at("plain.ts"), "export const x = 1;\n");
  for (const sub of ["app/[slug]", "routes/(group)"]) mkdirSync(at(sub), { recursive: true });
  await writeFile(at("app/[slug]/page.html"), '<h4 class="usa-alert__header">x</h4>\n');
  await writeFile(at("routes/(group)/+page.html"), '<h4 class="usa-alert__header">x</h4>\n');
  await writeFile(at("notes.md"), '<p class="usa-zzz"></p>\n');
});
afterAll(() => rm(dir, { recursive: true, force: true }));

/** Run the hook with a PostToolUse payload for `file`, capturing stderr. */
async function run(payload: unknown) {
  let stderr = "";
  const code = await hook(JSON.stringify(payload), {
    stderr: { write: (s: string) => void (stderr += s) },
  });
  return { code, stderr };
}
const edit = (file: string) => ({
  hook_event_name: "PostToolUse",
  tool_name: "Edit",
  tool_input: { file_path: file },
});

describe("claude-hook", () => {
  it.each([
    { file: "bad.html", code: 2, says: '"usa-alert__header" is not a USWDS class' },
    { file: "thing.ts", code: 2, says: '"usa-zzz" is not a USWDS class' },
    { file: "app/[slug]/page.html", code: 2, says: '"usa-alert__header" is not a USWDS class' },
    {
      file: "routes/(group)/+page.html",
      code: 2,
      says: '"usa-alert__header" is not a USWDS class',
    },
    { file: "good.html", code: 0, says: "" },
    { file: "plain.ts", code: 0, says: "" },
    { file: "notes.md", code: 0, says: "" },
  ])("exits $code for $file", async ({ file, code, says }) => {
    const result = await run(edit(at(file)));

    expect(result.code).toBe(code);
    expect(result.stderr).toContain(says);
    if (code === 2) {
      expect(result.stderr).toContain("Fix these USWDS markup errors");
      expect(result.stderr).toContain(`${at(file)}:`);
    }
  });

  it.each([{}, { tool_input: {} }, "not json"])(
    "ignores a payload without a file: %j",
    async (payload) => {
      const code = await hook(typeof payload === "string" ? payload : JSON.stringify(payload), {
        stderr: { write: () => {} },
      });
      expect(code).toBe(0);
    },
  );

  it("reports a file it can't read as a hook error (exit 1), not feedback for Claude", async () => {
    const result = await run(edit(at("missing.html")));

    expect(result.code).toBe(1);
  });
});
