# USWDS MCP Server

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that exposes USWDS documentation to LLMs. Reads directly from the Jekyll source files — no build step required.

## Tools

| Tool | Description |
|------|-------------|
| `list_components` | List all 45+ components with name, description, package, status, and URL |
| `get_component` | Full component docs: guidance, variants, SCSS settings, package info |
| `list_patterns` | List UX patterns with user story and description |
| `get_pattern` | Full pattern guidance including do's/don'ts and accessibility notes |
| `list_utilities` | List all CSS utility modules |
| `get_utility` | Full utility documentation with all CSS variables |
| `get_design_tokens` | Design tokens by category (color, spacing, typography, shadow, opacity, z-index, flex) |
| `search` | Full-text search across all components, patterns, and utilities |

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
