import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { writeTree } from "./lib/test-support/file-tree.js";
import { makeFixtureStore } from "./tools/test-support/fixture-store.js";
import { createMcpServer } from "./server.js";
import { TOOLS } from "./tools/index.js";
import { toInputSchema } from "./lib/tool-schema.js";
import { CONTENT_TYPES } from "./types.js";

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
  get_color_guidance: { slug: "overview" },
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

  it("reports the version in package.json as its own", async () => {
    const client = await connectedClient();
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

    expect(client.getServerVersion()?.version).toBe(pkg.version);
  });

  it("pins every tool's description, field descriptions and read-only annotations", async () => {
    const client = await connectedClient();

    const { tools } = await client.listTools();

    // Eval-tuned wording (#168): changing any of these strings needs a rerun of eval/markup.
    expect(
      tools.map((t) => ({
        name: t.name,
        description: t.description,
        annotations: t.annotations,
        fields: Object.fromEntries(
          Object.entries(t.inputSchema.properties ?? {}).map(([field, schema]) => [
            field,
            (schema as { description?: string }).description,
          ]),
        ),
      })),
    ).toMatchInlineSnapshot(`
      [
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get complete documentation for a single USWDS component including guidance, variants, SCSS settings, and package info. Pass the component slug (e.g. 'accordion', 'button'). To write markup for the component, start from get_component_markup (USWDS's own render) rather than from memory. For components that compose multi-field forms (e.g. form), check the relatedTemplates field for full-page form templates.",
          "fields": {
            "slug": "Component slug, e.g. 'accordion', 'button', 'date-picker'.",
          },
          "name": "get_component",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get the markup USWDS's own template renders for a component, to start from instead of writing the component from memory. Pass the component slug (e.g. 'accordion', 'alert') and optionally a variant; the result lists the variants available as availableVariants, so pick a variant from that list on a second call. A component that shows its states (such as error or disabled) may have them only in a showcase variant: copy the part you need. Replace the sample text, ids and hrefs with your own content and keep the classes, nesting and attributes as they are. Set heading levels to fit the page's heading outline; the sample's level is only what USWDS's template renders. A page has only one h1, so lower an h1 in the sample if the page already has one.",
          "fields": {
            "slug": "Component slug, e.g. 'accordion', 'alert', 'date-picker'.",
            "variant": "A variant id from availableVariants (e.g. 'usa-alert~error', 'usa-input--showcase') or the end of one after its '~' or '--' ('error', 'showcase'). Defaults to the base variant. An ambiguous end is rejected with the candidates; pass the full id.",
          },
          "name": "get_component_markup",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get the guidance for a USWDS page or form template: about, when to use, usability, accessibility, implementation, related, any additional sections, and the components it uses. Pass the template slug (e.g. 'landing', 'documentation', '404', 'address-form', 'sign-in'). For its markup and variants, call get_template_markup.",
          "fields": {
            "slug": "Template slug from search, e.g. 'landing', 'documentation', '404', 'address-form', 'sign-in'.",
          },
          "name": "get_template",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get the markup USWDS's own Twig template renders for a page or form template, to start a page or composite form from instead of writing its structure from memory. Pass the template slug (e.g. 'landing', 'documentation', '404', 'sign-in', 'address-form') and optionally a variant from availableVariants (e.g. 'lang-es'). Keep the landmarks, containers, grid and nesting as they are, and replace the sample content with your own.",
          "fields": {
            "slug": "Template slug from search, e.g. 'landing', 'documentation', '404', 'address-form', 'sign-in'.",
            "variant": "A variant id from availableVariants (e.g. 'usa-error~lang-es') or its end after '~' ('lang-es'). Defaults to the template's base variant.",
          },
          "name": "get_template_markup",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get the full guidance document for a USWDS UX pattern including when to use, do's and don'ts, accessibility guidance, conditional guidance items requiring user decisions, and related components. If the response contains a conditionalGuidance field, confirm those items with the user before implementing the parts of the pattern they affect.",
          "fields": {
            "slug": "Pattern slug. Use search to find slugs.",
          },
          "name": "get_pattern",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get one USWDS CSS utility module: its utilities, and every class it provides, grouped by the responsive and state prefixes they take (e.g. \`tablet:\`, \`hover:\`). A class whose only rule is its plain \`.class\` selector is given as that rule's declarations; any other class lists each rule's selector, declarations and enclosing at-rules. Classes are as USWDS compiles them with default settings; a project's settings can turn some off.",
          "fields": {
            "slug": "Utility slug, e.g. 'border', 'color', 'flex'.",
          },
          "name": "get_utility",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get one category of USWDS design tokens, as the USWDS site's YAML data lists them: each token's name, as used in utility classes and Sass functions, and its value. Categories include 'color', 'spacing', 'shadow', 'opacity', 'z-index', 'flex', 'order', 'special', 'conversion' and the typesetting ones, such as 'typesetting/size'. An unknown category lists them all.",
          "fields": {
            "category": "A token category, e.g. 'spacing', 'color' or 'typesetting/size'.",
          },
          "name": "get_design_tokens",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Get one USWDS color design-token guidance page by slug, including the guidance for choosing accessible color pairs. Use search with type 'color-guidance' to find page slugs.",
          "fields": {
            "slug": "Color guidance page slug from search, e.g. 'overview', 'theme-tokens', or 'system-tokens'.",
          },
          "name": "get_color_guidance",
        },
        {
          "annotations": {
            "openWorldHint": false,
            "readOnlyHint": true,
          },
          "description": "Search USWDS components, templates, patterns, utilities, and color guidance by keyword, or list them. With a query, returns up to \`limit\` ranked results with excerpts. Without one, lists every item of \`type\`, keyed by type: summaries, except that type 'utility' lists each module's utilities; get_utility adds its classes. Use the slugs with get_component, get_template, get_pattern, get_utility or get_color_guidance.",
          "fields": {
            "limit": "Max ranked results for a query, 1-20. Defaults to 10. Listing returns every item.",
            "query": "Search keywords, e.g. 'navigation menu', 'file upload'. Omit to list every item.",
            "type": "Filter by content type. Defaults to 'all'.",
          },
          "name": "search",
        },
      ]
    `);
  });

  it("passes the parsed, defaulted arguments to the handler, not the raw ones", async () => {
    const client = await connectedClient();

    const result = await client.callTool({ name: "search", arguments: {} });

    expect(result.isError).toBeFalsy();
    const listing = JSON.parse((result.content as Array<{ text: string }>)[0].text);
    expect(Object.keys(listing)).toEqual([...CONTENT_TYPES]);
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
