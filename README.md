# USWDS MCP Server

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that exposes USWDS documentation to LLMs. Reads directly from the Jekyll source files — no build step required.

## Tools

| Tool                   | Description                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `search`               | Full-text search across components, templates, patterns, and utilities                                             |
| `list_components`      | List all 45+ components with name, description, package, status, and URL                                           |
| `get_component`        | Full component docs: guidance, variants, SCSS settings, package info                                               |
| `get_component_markup` | The markup USWDS's own Twig template renders for a component variant (golden render)                               |
| `list_templates`       | List page and form templates                                                                                       |
| `get_template`         | Full template guidance, including the components it uses                                                           |
| `get_template_markup`  | The markup USWDS renders for a page or form template (golden render)                                               |
| `list_patterns`        | List UX patterns with user story and description                                                                   |
| `get_pattern`          | Full pattern guidance including do's/don'ts and accessibility notes                                                |
| `list_utilities`       | List all CSS utility modules                                                                                       |
| `get_utility`          | Full utility documentation with all CSS variables                                                                  |
| `get_design_tokens`    | Design tokens by category (color, spacing, typography, shadow, opacity, z-index, flex, conversion, order, special) |
| `check_contrast`       | WCAG contrast ratio + AA/AAA pass/fail for two hex colors                                                          |

## Setup

```bash
cd uswds-mcp
npm install
npm run build
```

## Add to Claude Code

Add to `~/.claude/settings.json` (user-level) or `.claude/settings.json` (project-level):

```json
{
  "mcpServers": {
    "uswds-docs": {
      "command": "node",
      "args": ["/home/ethan/devspace/uswds-mcp/dist/server.js"]
    }
  }
}
```

## Add to Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "uswds-docs": {
      "command": "node",
      "args": ["/home/ethan/devspace/uswds-mcp/dist/server.js"]
    }
  }
}
```

## Development (no build step)

```bash
npm run dev
```

Requires `tsx` (included in devDependencies).

## Where the content comes from

The server serves one pinned USWDS release, set in `src/config.ts`:

| Repo                                                                  | Commit    | What it provides                                                            |
| --------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------- |
| [ethangardner/uswds](https://github.com/ethangardner/uswds)           | `92391c3` | `packages/`, which the golden renders come from; the `v3.14.0` tag          |
| [ethangardner/uswds-site](https://github.com/ethangardner/uswds-site) | `ff93f88` | the guidance, templates, patterns, utilities and tokens; the 3.14.0 release |

On first start, the server fetches only the folders it reads from each commit (about 19 MB on disk) with git into
`$XDG_CACHE_HOME/uswds-mcp/`, or `~/.cache/uswds-mcp/` when `XDG_CACHE_HOME` isn't set. Each commit and set of
folders gets its own cache folder, which never changes once fetched, so later starts read the cache without touching
the network. The first start needs git 2.35 or later and network access; without them, it exits 1 and says why:

```
uswds-mcp can't get USWDS 3.14.0 and won't start. It fetches the pinned commits once, on first start, so it needs git and network access then:
- uswds: couldn't fetch https://github.com/ethangardner/uswds.git at 92391c3b1bf536d15fe85846c16c2c0937049b16. fatal: unable to access 'https://github.com/ethangardner/uswds.git/': Could not resolve host: github.com
```

An MCP client waits for the server to start, and on a slow connection it may give up before the first fetch
finishes. To fill the cache ahead of time, run the server once from a terminal. It fetches, loads, and exits when its
input closes:

```bash
node dist/server.js < /dev/null
```

Each golden render reports the release's tag (e.g. `v3.14.0`) as `uswdsVersion`, and the guidance tools report it as
`resolvedRef`.

To move to a new USWDS release, change `USWDS_VERSION`, `SOURCE_PIN.commit` and `SITE_PIN.commit` together in
`src/config.ts`. The next start fetches the new commits; old cache folders can be deleted.
