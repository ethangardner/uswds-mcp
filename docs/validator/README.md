# USWDS markup validator

A deterministic checker for USWDS markup: the same markup and USWDS version always give the same
report. It's built for agents that write USWDS markup, and for teams that want to require that
markup is real USWDS. It runs three ways, all on the same core:

- **MCP tool** `validate_markup` (this server). Agents call it after writing markup.
- **CLI** `uswds-validate`, for hooks and CI.
- **Library** `validate(source, options)` in `src/validator/index.ts`.

The reference data is committed per USWDS version (`src/validator/data/<ref>/`), so none of these
needs a USWDS checkout. Design decisions are in [ADR 0001](../adr/0001-markup-validator.md).

## What it checks

- **Classes:** every `usa-*` class exists at the USWDS version, with a did-you-mean
  (`usa-alert__header` → `usa-alert__heading`), and near-miss utility classes (`margin-top-12`).
- **BEM:** a modifier needs its base class; an element class needs its block as an ancestor.
- **Component anatomy** from hand-authored specs (`src/validator/specs/`): which element each part
  is, required attributes and ids, parents, required children, ARIA, roles, id references, and
  landmarks.
- **Runtime markup:** classes USWDS JavaScript generates, which you shouldn't write by hand.
- **Deprecations** and "use with caution" components.
- **HTML** via html-validate's built-in rules (content model, duplicate ids, ARIA misuse, WCAG
  techniques), tuned for USWDS markup.

Every rule is listed in the [rule catalog](rules.md).

## Fragment vs. document

By default, input is a **fragment**: a snippet that sits inside a page. In fragment mode:

- an id reference whose target isn't in the snippet is a **warning** ("make sure it exists on the
  page"), not an error;
- a part whose required parent is missing is a **warning** when it's at the snippet's root.

Pass `fragment: false` (`--no-fragment`) for a whole document: these become errors, a doctype is
required, and the banner is expected before the header. The CLI treats a file containing `<html`
as a document.

## Formats

- **`html`**: markup.
- **`lit`**: a JS/TS file. Each Lit `` html`…` `` template (imported from `lit` or `lit-html`) is
  validated as a fragment, with positions in the file. `${…}` expressions are dynamic: no rule
  errors on them, and static class tokens beside them are still checked.
- **`auto`** (the CLI and MCP default): `.html` is html, `.ts`/`.js`/`.mjs` is lit; input without a
  file name is sniffed, and an info message says when the format was assumed.

## USWDS versions

Reference data is committed for each supported version (`src/validator/data/<ref>/`; currently
v3.13.0 and v3.14.0). Validate a project pinned to an older USWDS against its own version:
`uswdsVersion: "v3.13.0"` (library and MCP tool) or `--uswds-version v3.13.0` (CLI). The default
is the newest committed version, never the local uswds clone's tags, so results match on every
machine. An unknown version is an error listing the available ones (CLI exit 2, MCP `isError`).

Component specs are shared across versions. Lifecycle status comes from uswds-site, which isn't
versioned per USWDS release, so it reflects the current site for every version.

## Severities and exit codes

| Severity  | Meaning                                                                                |
| --------- | -------------------------------------------------------------------------------------- |
| `error`   | Not valid USWDS markup. `valid` is false.                                              |
| `warning` | Probably wrong, but it may be intentional or depend on the page (fragment references). |
| `info`    | Something wasn't checked, or a note (skipped custom element, assumed format).          |

The CLI's `--reporter` is `stylish` (default), `json`, or `sarif` (SARIF 2.1.0, for code
scanning). CLI exit codes: `0` no errors (and warnings within `--max-warnings`), `1` errors or too many
warnings, `2` a usage or I/O error.

## Reading a message

Each message has `ruleId`, `severity`, `message`, `line`, `column`, and when available:

- `expected`: the markup to write instead;
- `docsUrl`: the USWDS guidance;
- `source`: the USWDS template, JavaScript, or docs file the rule comes from;
- `component` and `part`: which spec part the message is about.

The full contract is [`schemas/validation-report.schema.json`](../../schemas/validation-report.schema.json).

## Limitations

- **Dynamic values** in Lit templates aren't checked; their runtime values are unknown.
- **Custom elements** (`<usa-*>` web components, `<my-widget>`) are skipped with an info message.
  Validate the markup they render separately.
- **JSX/React and Svelte** aren't supported yet.
- **Theme settings** can enable utilities the default compiled CSS lacks, so unknown utility
  classes are warnings, not errors.
- Specs describe the markup an author writes. Markup that USWDS JavaScript produces at runtime
  (for example `role="dialog"` on a modal) isn't expected in source.

## Setting it up

- [Claude Code hook](claude-code-hook.md): validate every file an agent writes.
- [CI](ci.md): fail a pull request on invalid USWDS markup.
