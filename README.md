# USWDS MCP Server

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that exposes USWDS documentation to LLMs. Reads directly from the Jekyll source files — no build step required.

## Tools

| Tool                   | Description                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `search`               | Keyword search across components, templates, patterns, utilities, and color guidance; with no query, lists every item |
| `get_component`        | Full component docs: guidance, variants, SCSS settings, package info                                                  |
| `get_component_markup` | The markup USWDS's own Twig template renders for a component variant (golden render)                                  |
| `get_template`         | Full template guidance, including the components it uses                                                              |
| `get_template_markup`  | The markup USWDS renders for a page or form template (golden render)                                                  |
| `get_pattern`          | Full pattern guidance including do's/don'ts and accessibility notes                                                   |
| `get_utility`          | A utility module's classes, complete CSS rules, and responsive and state prefixes                                     |
| `get_design_tokens`    | One category of design tokens (color, spacing, typesetting/size, ...), as the site's YAML data lists them             |
| `get_color_guidance`   | Color design-token guidance, including how to choose accessible color pairs                                           |

## Setup

```bash
cd uswds-mcp
npm install
npm run build
```

## Add to Claude Code

Replace `/absolute/path/to/uswds-mcp` below with the directory where you cloned this repository.

Add to `~/.claude/settings.json` (user-level) or `.claude/settings.json` (project-level):

```json
{
  "mcpServers": {
    "uswds-docs": {
      "command": "node",
      "args": ["/absolute/path/to/uswds-mcp/dist/server.js"]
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
      "args": ["/absolute/path/to/uswds-mcp/dist/server.js"]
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

| Repo                                                    | Commit    | What it provides                                                                                  |
| ------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| [uswds/uswds](https://github.com/uswds/uswds)           | `92391c3` | `packages/`, which the golden renders and the utility class table come from; the `v3.14.0` tag    |
| [uswds/uswds-site](https://github.com/uswds/uswds-site) | `ff93f88` | component, template, pattern, utility, token, and color design-token guidance; the 3.14.0 release |

On first start, the server fetches only the folders it reads from each commit (about 19 MB on disk) with git into
`$XDG_CACHE_HOME/uswds-mcp/`, or `~/.cache/uswds-mcp/` when `XDG_CACHE_HOME` isn't set. Each commit and set of
folders gets its own cache folder, which never changes once fetched, so later starts read the cache without touching
the network. The first start needs git 2.35 or later and network access; without them, it exits 1 and says why:

```
uswds-mcp can't get USWDS 3.14.0 and won't start. It fetches the pinned commits once, on first start, so it needs git and network access then:
- uswds: couldn't fetch https://github.com/uswds/uswds.git at 92391c3b1bf536d15fe85846c16c2c0937049b16. fatal: unable to access 'https://github.com/uswds/uswds.git/': Could not resolve host: github.com
```

An MCP client waits for the server to start, and on a slow connection it may give up before the first fetch
finishes. To fill the cache ahead of time, run the server once from a terminal. It fetches, loads, and exits when its
input closes:

```bash
node dist/server.js < /dev/null
```

Every tool that includes `uswdsVersion` reports the bare release number (e.g. `3.14.0`). Guidance tools also report
the release's tag (e.g. `v3.14.0`) as `resolvedRef`.

To move to a new USWDS release, change `USWDS_VERSION`, `SOURCE_PIN.commit` and `SITE_PIN.commit` together in
`src/config.ts`. The next start fetches the new commits; old cache folders can be deleted.
Then run `npm run generate:utilities` to recompile the utility class table in `src/data/utility-classes.json` from
the new source, and commit it. CI fetches both pinned trees and fails when the committed table doesn't match the
pinned source or when a generated class isn't assigned exactly once (apart from documented omissions).

## License

This project is dedicated to the public domain under [CC0 1.0 Universal](LICENSE.md), the same license USWDS uses
for its own work. It is an unofficial project: it is not affiliated with, endorsed by, or maintained by GSA or the
USWDS team. The USWDS content it serves comes from the pinned commits above and keeps the licenses stated in those
repositories.
