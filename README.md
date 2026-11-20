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
      "args": ["/home/ethan/devspace/uswds-mcp/dist/server.js"],
      "env": {
        "USWDS_SITE_ROOT": "/home/ethan/devspace/uswds-site"
      }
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
      "args": ["/home/ethan/devspace/uswds-mcp/dist/server.js"],
      "env": {
        "USWDS_SITE_ROOT": "/home/ethan/devspace/uswds-site"
      }
    }
  }
}
```

## Development (no build step)

```bash
npm run dev
```

Requires `tsx` (included in devDependencies).

## Configuration

`USWDS_SITE_ROOT` — path to the uswds-site repo root. Defaults to the `uswds-site` sibling directory (`../uswds-site` relative to this project's parent, i.e. `~/devspace/uswds-site`).

`USWDS_SOURCE_ROOT` — path to a local clone of the [uswds](https://github.com/uswds/uswds) repo. Defaults to the `uswds` sibling directory (`~/devspace/uswds`).

`USWDS_SOURCE_REF` — optional. Pins source reads to a specific git ref (tag, branch, or commit). If unset
(the default), the server resolves the most recent stable `vX.Y.Z` release tag in `USWDS_SOURCE_ROOT` at
startup and uses that for the life of the process.

### Golden renders

`get_component_markup` and `get_template_markup` render USWDS's Twig templates from the source at the resolved
ref. The source is read from git history (`git archive` of `packages/` at that ref), so the renders come from the
latest released USWDS version **regardless of which branch is currently checked out** in `USWDS_SOURCE_ROOT`.

The resolved ref and commit are logged to stderr on startup, and each render reports the ref as `uswdsVersion`. If a
newer USWDS version has been released upstream but isn't showing up, run `git fetch --tags` in
`USWDS_SOURCE_ROOT` — the server picks up new tags the next time it starts.
