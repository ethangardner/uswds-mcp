import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { writeTree } from "./lib/test-support/file-tree.js";
import { makeFixtureStore } from "./tools/test-support/fixture-store.js";
import { createMcpServer } from "./server.js";
import { TOOLS } from "./tools/index.js";
import { toInputSchema } from "./lib/tool-schema.js";

const execFileAsync = promisify(execFile);

// Minimal valid input for each tool, keyed by the exact set of tools the server should expose:
// a tool registered without an entry here, or an entry for a tool that's gone, fails the
// list_tools test.
const MINIMAL_ARGS: Record<string, Record<string, unknown>> = {
  get_component: { slug: "accordion" },
  get_component_markup: { slug: "accordion" },
  get_template: { slug: "landing" },
  get_template_markup: { slug: "landing" },
  get_pattern: { slug: "create-account" },
  get_utility: { slug: "border" },
  get_design_tokens: { category: "spacing" },
  search: { query: "accordion" },
};

const SLUG_TOOLS = Object.keys(MINIMAL_ARGS).filter(
  (name) => !["get_design_tokens", "search"].includes(name),
);

// A wrong-type argument per tool, and the field the error should name. Tools take a `slug`
// string unless listed here.
const WRONG_TYPE_ARGS: Record<string, { args: Record<string, unknown>; field: string }> = {
  ...Object.fromEntries(SLUG_TOOLS.map((name) => [name, { args: { slug: 123 }, field: "slug" }])),
  get_design_tokens: { args: { category: 123 }, field: "category" },
  search: { args: { limit: "ten" }, field: "limit" },
};

// Tools with a required field, and the field a call with no arguments should name. `search` has
// none: every one of its fields has a default.
const MISSING_ARGS: Record<string, string> = {
  ...Object.fromEntries(SLUG_TOOLS.map((name) => [name, "slug"])),
  get_design_tokens: "category",
};

async function connectedClient() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(makeFixtureStore());
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

describe("MCP server wiring (in-memory transport)", () => {
  it("list_tools returns exactly the expected tool set with a valid schema shape", async () => {
    const client = await connectedClient();

    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(MINIMAL_ARGS).sort());
    const byName = new Map(TOOLS.map((t) => [t.name, t]));
    for (const tool of tools) {
      // Served inputSchema must match what the tool's own zod schema derives — not just
      // "some object" — so drift between the two can't slip past this test.
      expect(tool.inputSchema).toEqual(toInputSchema(byName.get(tool.name)!.schema));
      expect(typeof tool.description).toBe("string");
      expect(tool.description.length).toBeGreaterThan(0);
    }
  });

  it("marks every tool read-only, since none of them write or call outside this server's own data", async () => {
    const client = await connectedClient();

    const { tools } = await client.listTools();

    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  async function expectInvalidArg(name: string, args: Record<string, unknown>, field: string) {
    const client = await connectedClient();

    const result = await client.callTool({ name, arguments: args });

    expect(result.isError).toBe(true);
    const text = (result.content as Array<{ text: string }>)[0].text;
    expect(text.startsWith(field)).toBe(true);
    expect(text).not.toContain("ZodError");
  }

  it.each(Object.entries(WRONG_TYPE_ARGS))(
    "rejects %s's wrong-type argument with a message naming the field, not a raw ZodError dump",
    (name, { args, field }) => expectInvalidArg(name, args, field),
  );

  it.each(Object.entries(MISSING_ARGS))(
    "rejects %s called without its required %s argument, naming the field",
    (name, field) => expectInvalidArg(name, {}, field),
  );

  it("calling every registered tool with minimal valid input dispatches without an uncaught exception", async () => {
    const client = await connectedClient();

    for (const [name, args] of Object.entries(MINIMAL_ARGS)) {
      const result = await client.callTool({ name, arguments: args });

      // This asserts protocol-level well-formedness only — that the JSON-RPC
      // round trip never throws and every tool always returns a well-formed
      // ToolResult. Whether the *specific* lookup found data or returned a
      // graceful not-found isError is a Tier 1/3 concern, not this test's.
      expect(Array.isArray(result.content)).toBe(true);
      expect((result.content as unknown[]).length).toBeGreaterThan(0);
      for (const block of result.content as Array<{ text: unknown }>) {
        expect(typeof block.text).toBe("string");
      }
    }
  });

  // Claude Code defers MCP tools, so before an agent loads one it sees only tool names and these
  // instructions. Without them, agents skipped the markup tools (#168).
  it("sends instructions that point agents at registered markup tools before they write markup", async () => {
    const client = await connectedClient();

    const instructions = client.getInstructions() ?? "";
    const named = instructions.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [];

    expect(named).toEqual(expect.arrayContaining(["get_component_markup", "get_template_markup"]));
    expect(Object.keys(MINIMAL_ARGS)).toEqual(expect.arrayContaining(named));
  });

  it("returns a graceful error (not a crash) for an unregistered tool name", async () => {
    const client = await connectedClient();

    const result = await client.callTool({ name: "not_a_real_tool", arguments: {} });

    expect(result.isError).toBe(true);
  });
});

describe("starting the server", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await writeTree({ "not-a-dir": "" });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("exits 1 before loading content when the pinned trees can't be fetched", async () => {
    // A cache under a regular file can't be created, so this fails without touching the network.
    const err = await execFileAsync("node_modules/.bin/tsx", ["src/server.ts"], {
      env: { ...process.env, XDG_CACHE_HOME: path.join(dir, "not-a-dir") },
      timeout: 10_000,
    }).catch((e: unknown) => e);

    expect(err).toMatchObject({
      code: 1,
      stderr: expect.stringMatching(
        /won't start.*\n- uswds: couldn't fetch .*\n- uswds-site: couldn't fetch /s,
      ),
    });
    expect((err as { stderr: string }).stderr).not.toMatch(
      /Loading USWDS|failed to load|could not load/,
    );
  });
});
