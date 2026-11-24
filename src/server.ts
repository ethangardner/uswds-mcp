import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { loadAllContent } from "./loaders/index.js";
import { TOOLS } from "./tools/index.js";
import { errorResult, invalidArgsResult } from "./lib/tool-result.js";
import { ensurePinnedTree } from "./lib/pinned-tree.js";
import { SITE_PIN, SOURCE_PIN, USWDS_VERSION, pinnedTreeDir } from "./config.js";
import type { ContentStore } from "./types.js";

export function createMcpServer(store: ContentStore): Server {
  const server = new Server(
    { name: "uswds-docs", version: "0.1.0" },
    {
      capabilities: { tools: {} },
      // Wording measured in #168: with it, 0 of 40 agent runs skipped the tools, against 9 of 40
      // without. Rerun eval/markup before rewording.
      instructions:
        "Reference for USWDS 3.14.0 (U.S. Web Design System). Before writing or editing any USWDS " +
        "markup, call get_component_markup for each component, or get_template_markup for a full " +
        "page, and start from the markup it returns instead of writing it from memory. Use search " +
        "when you don't know a component's name.",
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: t.annotations,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = TOOLS.find((t) => t.name === request.params.name);
    if (!tool) {
      return errorResult(`Unknown tool: ${request.params.name}`);
    }
    const parsed = tool.schema.safeParse(request.params.arguments ?? {});
    if (!parsed.success) return invalidArgsResult(parsed.error);
    try {
      return await tool.handler(parsed.data, store);
    } catch (err) {
      return errorResult(String(err));
    }
  });

  return server;
}

async function main() {
  // Settled, not raced: exiting while the other fetch runs would leave its staging directory.
  const fetches = await Promise.allSettled(
    [SOURCE_PIN, SITE_PIN].map((pin) => ensurePinnedTree(pin, pinnedTreeDir(pin))),
  );
  const problems = fetches.flatMap((f) =>
    f.status === "rejected" ? [String(f.reason.message)] : [],
  );
  if (problems.length) {
    process.stderr.write(
      `uswds-mcp can't get USWDS ${USWDS_VERSION} and won't start. It fetches the pinned commits ` +
        `once, on first start, so it needs git and network access then:\n` +
        problems.map((p) => `- ${p}\n`).join(""),
    );
    process.exit(1);
  }

  process.stderr.write(`Loading USWDS ${USWDS_VERSION} documentation...\n`);
  const store = await loadAllContent();
  process.stderr.write(
    `Loaded ${store.components.size} components, ${store.templates.size} templates, ${store.patterns.size} patterns, ${store.utilities.size} utilities\n`,
  );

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
