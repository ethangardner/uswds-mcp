import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { rm, symlink } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createGitFixtureRepo, removeGitFixtureRepo } from "./lib/test-support/git-fixture.js";
import { makeFixtureStore } from "./tools/test-support/fixture-store.js";
import { writeTree } from "./lib/test-support/file-tree.js";
import type { createMcpServer as CreateMcpServer, isEntryPoint as IsEntryPoint } from "./server.js";
import type { TOOLS as ToolsList } from "./tools/index.js";

let sourceRoot: string;
let createMcpServer: typeof CreateMcpServer;
let isEntryPoint: typeof IsEntryPoint;
let TOOLS: typeof ToolsList;

// Minimal valid input for each tool, so the "call every tool" pass below can
// dispatch without a schema-validation rejection. Keyed by tool name so a new
// tool added to TOOLS without an entry here fails loudly instead of silently
// skipping coverage.
function minimalArgsFor(toolName: string): unknown {
  const args: Record<string, unknown> = {
    list_components: {},
    list_templates: {},
    list_patterns: {},
    list_utilities: {},
    list_settings: {},
    get_setup: {},
    get_component: { slug: "accordion" },
    get_component_markup: { slug: "accordion" },
    get_template: { slug: "landing" },
    get_template_markup: { slug: "landing" },
    get_pattern: { slug: "create-account" },
    get_utility: { slug: "border" },
    get_settings: { category: "general" },
    get_design_tokens: { category: "color" },
    search: { query: "accordion" },
    check_contrast: { foreground: "#000000", background: "#ffffff" },
    list_uswds_source: {},
    get_uswds_source_file: { path: "packages/usa-accordion/src/index.js" },
    search_uswds_source: { query: "place-icon" },
    get_component_source: { slug: "accordion" },
    get_icon_recolorability: { slug: "accordion" },
  };
  if (!(toolName in args)) {
    throw new Error(`No minimal test input registered for tool "${toolName}" in server.test.ts`);
  }
  return args[toolName];
}

async function connectedClient() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(makeFixtureStore());
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

beforeAll(async () => {
  sourceRoot = await createGitFixtureRepo();
  process.env.USWDS_SOURCE_ROOT = sourceRoot;
  ({ createMcpServer, isEntryPoint } = await import("./server.js"));
  ({ TOOLS } = await import("./tools/index.js"));
});

afterAll(async () => {
  delete process.env.USWDS_SOURCE_ROOT;
  await removeGitFixtureRepo(sourceRoot);
});

describe("MCP server wiring (in-memory transport)", () => {
  it("list_tools returns exactly the registered tools with a valid schema shape", async () => {
    const client = await connectedClient();

    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
      expect(typeof tool.description).toBe("string");
      expect(tool.description.length).toBeGreaterThan(0);
    }
  });

  it("calling every registered tool with minimal valid input dispatches without an uncaught exception", async () => {
    const client = await connectedClient();

    for (const tool of TOOLS) {
      const result = await client.callTool({
        name: tool.name,
        arguments: minimalArgsFor(tool.name),
      });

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

  it("returns a graceful error (not a crash) for an unregistered tool name", async () => {
    const client = await connectedClient();

    const result = await client.callTool({ name: "not_a_real_tool", arguments: {} });

    expect(result.isError).toBe(true);
  });
});

describe("isEntryPoint", () => {
  let dir: string;

  beforeAll(async () => {
    // other.js exists, so its case is decided by comparing paths; missing.js is never written.
    dir = await writeTree({ "server.js": "", "other.js": "" });
    // npm and npx start a package's bin through a symlink like this one in node_modules/.bin.
    await symlink(path.join(dir, "server.js"), path.join(dir, "bin-link"));
  });

  afterAll(() => rm(dir, { recursive: true, force: true }));

  it.each([
    ["server.js", true],
    ["bin-link", true],
    ["other.js", false],
    ["missing.js", false],
    [undefined, false],
  ])("treats %s as the entry point: %s", (name, expected) => {
    const argv1 = name && path.join(dir, name);

    expect(isEntryPoint(argv1, pathToFileURL(path.join(dir, "server.js")).href)).toBe(expected);
  });
});
