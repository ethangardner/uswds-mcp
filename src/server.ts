import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { loadAllContent } from "./loaders/index.js";
import { TOOLS } from "./tools/index.js";
import { errorResult } from "./lib/tool-result.js";
import { getSourceRef, resolveSourceCommit } from "./lib/git-source.js";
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
      `Warning: could not resolve USWDS source ref — golden renders will fail. ${String(err)}\n`,
    );
  }

  const server = createMcpServer(store);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

// Only run the server when this file is executed directly (`node dist/server.js`
// / `tsx src/server.ts`), not when it's imported as a module — e.g. by tests
// that just want createMcpServer() without spinning up a real stdio server
// against real on-disk content.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    process.stderr.write(`Fatal error: ${err}\n`);
    process.exit(1);
  });
}
