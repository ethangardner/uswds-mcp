import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { loadAllContent } from "./loaders/index.js";
import { TOOLS } from "./tools/index.js";
import { errorResult } from "./lib/tool-result.js";
import { getSourceRef, resolveSourceCommit } from "./lib/git-source.js";
import { assertSiteRoot } from "./config.js";
import type { ContentStore } from "./types.js";

export function createMcpServer(store: ContentStore): Server {
  const server = new Server(
    { name: "uswds-docs", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = TOOLS.find((t) => t.name === request.params.name);
    if (!tool) {
      return errorResult(`Unknown tool: ${request.params.name}`);
    }
    try {
      return await tool.handler(request.params.arguments, store);
    } catch (err) {
      return errorResult(String(err));
    }
  });

  return server;
}

async function main() {
  await assertSiteRoot();
  process.stderr.write("Loading USWDS documentation...\n");
  const store = await loadAllContent();
  process.stderr.write(
    `Loaded ${store.components.size} components, ${store.templates.size} templates, ${store.patterns.size} patterns, ${store.utilities.size} utilities\n`,
  );

  try {
    const ref = await getSourceRef();
    const commit = await resolveSourceCommit();
    process.stderr.write(`USWDS source pinned to ${ref} (${commit.slice(0, 7)})\n`);
  } catch (err) {
    process.stderr.write(
      `Warning: could not resolve USWDS source ref — source tools will fail. ${String(err)}\n`,
    );
  }

  const server = createMcpServer(store);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

/**
 * Whether `argv1`, the script node was asked to run, is the module at `moduleUrl`. Compares real
 * paths because npm and npx start a package's bin through a symlink in node_modules/.bin.
 */
export function isEntryPoint(argv1: string | undefined, moduleUrl: string): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

// Only run the server when this file is executed directly, not when tests import
// createMcpServer() from it.
if (isEntryPoint(process.argv[1], import.meta.url)) {
  main().catch((err) => {
    process.stderr.write(`Fatal error: ${err}\n`);
    process.exit(1);
  });
}
