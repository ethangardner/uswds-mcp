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
| `search`                  | Full-text search across all components, patterns, utilities, and settings                                          |
| `list_uswds_source`       | Browse the USWDS source code tree (packages, stylesheets, etc.)                                                    |
| `get_uswds_source_file`   | Get the raw content of any file from the USWDS source                                                              |
| `search_uswds_source`     | Grep the USWDS source code for a string or pattern                                                                 |
| `get_component_source`    | Get a component's SCSS/JS/Twig source, grouped by category                                                         |
| `check_contrast`          | WCAG contrast ratio + AA/AAA pass/fail for two hex colors                                                          |
| `get_icon_recolorability` | Classify a component's icons as CSS-recolorable (mask-image) or not (static background-image)                      |
| `validate_markup`         | Check markup against USWDS; returns a deterministic report with line/column messages (`structuredContent`)         |

## Validate markup from the command line

`uswds-validate` runs the same checks as the `validate_markup` tool, for Claude Code hooks and CI.
After `npm run build`:

```sh
node dist/cli/uswds-validate.js page.html "src/**/*.html"
cat snippet.html | node dist/cli/uswds-validate.js -
```

A file containing `<html` is checked as a whole document; anything else as a fragment. Override
with `--fragment` or `--no-fragment`. Exit codes: `0` no errors, `1` errors (or more warnings than
`--max-warnings <n>`), `2` a usage or I/O error. Run with `--help` for every option.

Reporters (`--reporter`):

- `stylish` (default): one line per message, then a summary. Color only on a TTY, and never when
  `NO_COLOR` is set.

  ```text
  page.html:2:8  error  Duplicate ID "a"  no-dup-id

  1 problem (1 error, 0 warnings)
  ```

- `json`: `[{ "file": "page.html", "report": Report }]`, sorted by path. Each `report` matches
  [`schemas/validation-report.schema.json`](schemas/validation-report.schema.json).

- `sarif`: one [SARIF 2.1.0](https://docs.oasis-open.org/sarif/sarif/v2.1.0/) log, for GitHub code
  scanning and SARIF viewers. Levels map `error`/`warning`/`info` to `error`/`warning`/`note`;
  uris are relative to the working directory (`stdin` for stdin); `expected` is appended to each
  message. Deterministic like `json`. See [docs/validator/ci.md](docs/validator/ci.md).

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

### USWDS source tools

The `list_uswds_source`, `get_uswds_source_file`, `search_uswds_source`, and `get_component_source` tools read
file content directly from git history via `git show`/`git ls-tree`/`git grep` against the resolved ref. This
means they return the code at the latest released USWDS version **regardless of which branch is currently
checked out** in `USWDS_SOURCE_ROOT` — no `git checkout` of your working copy is needed or performed, and tags
are repo-wide so they aren't affected by the checked-out branch either.

The resolved ref and commit are logged to stderr on startup, and included as a `ref` field in every source
tool's response. If a newer USWDS version has been released upstream but isn't showing up, run
`git fetch --tags` in `USWDS_SOURCE_ROOT` — the server picks up new tags the next time it starts.
