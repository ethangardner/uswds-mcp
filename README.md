# USWDS MCP Server

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that exposes USWDS documentation to LLMs. Reads directly from the Jekyll source files — no build step required.

## Tools

| Tool                      | Description                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `list_components`         | List all 45+ components with name, description, package, status, and URL                                           |
| `get_component`           | Full component docs: guidance, variants, SCSS settings, package info                                               |
| `list_patterns`           | List UX patterns with user story and description                                                                   |
| `get_pattern`             | Full pattern guidance including do's/don'ts and accessibility notes                                                |
| `list_utilities`          | List all CSS utility modules                                                                                       |
| `get_utility`             | Full utility documentation with all CSS variables                                                                  |
| `list_settings`           | List global theme settings groups (general, color, spacing, typography, utilities)                                 |
| `get_settings`            | Full global theme settings for a category, incl. the utility-modules table                                         |
| `get_design_tokens`       | Design tokens by category (color, spacing, typography, shadow, opacity, z-index, flex, conversion, order, special) |
| `get_dtcg_tokens`         | Tokens from a DTCG token package (`USWDS_DTCG_TOKENS_ROOT`) by tier, path, or USWDS Sass variable                  |
| `get_token_overrides`     | Turn DTCG tokens into a `@use "uswds" with (...)` block and USWDS function calls, or `--usa-*` custom properties   |
| `search`                  | Full-text search across all components, patterns, utilities, and settings                                          |
| `list_uswds_source`       | Browse the USWDS source code tree (packages, stylesheets, etc.)                                                    |
| `get_uswds_source_file`   | Get the raw content of any file from the USWDS source                                                              |
| `search_uswds_source`     | Grep the USWDS source code for a string or pattern                                                                 |
| `get_component_source`    | Get a component's SCSS/JS/Twig source, grouped by category                                                         |
| `check_contrast`          | WCAG contrast ratio + AA/AAA pass/fail for two hex colors                                                          |
| `get_icon_recolorability` | Classify a component's icons as CSS-recolorable (mask-image) or not (static background-image)                      |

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

`USWDS_DTCG_TOKENS_ROOT` — optional. Absolute path to a DTCG token package root, the folder that contains
`tokens/` (e.g. `/home/<you>/devspace/uswds-elements-fork/packages/tokens`; MCP clients don't expand `~`). The
server reads every `tokens/**/*.json` file at startup and serves the tokens through `get_dtcg_tokens` and
`get_token_overrides`. There's no default. When it's unset or empty, both tools return an error. The same
happens when the folder has no `tokens/` directory, invalid JSON, a path defined twice, or a broken alias, and
the load failure is logged to stderr. The other tools are unaffected. With `format: "scss"`,
`get_token_overrides` compares against the setting defaults in USWDS source
(`packages/uswds-core/src/styles/settings/_settings-*.scss` at the resolved ref), so it also needs
`USWDS_SOURCE_ROOT`.

### USWDS source tools

The `list_uswds_source`, `get_uswds_source_file`, `search_uswds_source`, and `get_component_source` tools read
file content directly from git history via `git show`/`git ls-tree`/`git grep` against the resolved ref. This
means they return the code at the latest released USWDS version **regardless of which branch is currently
checked out** in `USWDS_SOURCE_ROOT` — no `git checkout` of your working copy is needed or performed, and tags
are repo-wide so they aren't affected by the checked-out branch either.

The resolved ref and commit are logged to stderr on startup, and included as a `ref` field in every source
tool's response. If a newer USWDS version has been released upstream but isn't showing up, run
`git fetch --tags` in `USWDS_SOURCE_ROOT` — the server picks up new tags the next time it starts.
