# USWDS markup eval set

A hand-labeled set of real agent output: USWDS markup written by an LLM agent with the uswds-mcp
server enabled and no validator. It answers two questions for epic #32:

1. **Baseline.** How defective is agent-written USWDS markup today? See
   [`baseline.md`](baseline.md).
2. **Validator accuracy (later, #58).** Against these labels, what precision and recall does the
   validator reach, and how much does running it in the agent loop cut defects?

| File                                                                                       | What it is                                                                                 |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| [`prompts.json`](prompts.json)                                                             | 40 prompts: 30 plain HTML (`h*`), 10 Lit components (`l*`)                                 |
| [`samples/`](samples/)                                                                     | One agent output per prompt: `<id>.html` or `<id>.ts`                                      |
| [`samples/index.json`](samples/index.json)                                                 | Provenance per sample: model, date, MCP server commit, full prompt, tool calls             |
| [`labels.json`](labels.json)                                                               | The resolved labels, one array of defects per sample                                       |
| [`labels/`](labels/)                                                                       | The two independent labeling passes and how disagreements were resolved                    |
| [`baseline.md`](baseline.md)                                                               | Baseline defect rate                                                                       |
| [`generate.mjs`](generate.mjs)                                                             | The script that produced `samples/` (and, with `EVAL_SET=validated`, `samples-validated/`) |
| [`samples-validated/`](samples-validated/)                                                 | The same prompts rerun with the validator in the loop (#58)                                |
| [`labels-validated.json`](labels-validated.json), [`labels-validated/`](labels-validated/) | Resolved labels and both passes for the rerun                                              |
| [`capped-hook.mjs`](capped-hook.mjs)                                                       | The Claude Code hook used for the rerun, capped at 3 failing validations                   |
| [`results.md`](results.md)                                                                 | Baseline vs. validator in the loop, and validator precision and recall                     |

## Labeling guide

### What counts as a defect

A **defect** is a deviation from USWDS reference markup or guidance that changes **styling**,
**behavior**, or **accessibility**.

Not defects:

- Formatting, indentation, attribute order, quote style, comments.
- Content and wording: placeholder text, link targets like `href="/sign-in"`, how many items a
  list has, which states are in a dropdown.
  Placeholder fragment links (`href="#apply"`) count as content too, unless USWDS needs the
  target, like the skip link's `#main-content`.
- Choices the prompt left open, as long as USWDS supports them: heading level, which button
  variant, `usa-link` on an inline link or not.
- Missing page plumbing: `<link>` to USWDS CSS, `<script>` for `uswds.min.js`, `<html>`/`<head>`
  on a fragment. The sample is judged as markup that would sit inside a correctly set-up page.
- Lit logic that doesn't change the rendered markup, such as how state is stored. Do label Lit
  code that renders wrong markup, such as a `class` binding that never adds the modifier.

When unsure, ask: "If I swapped this for USWDS's reference markup, would anything a user sees,
hears, or does change?" If not, it isn't a defect.

### Reference

Judge against USWDS **v3.14.0**, the ref the validator targets. Use these sources, in this order:

1. The component's Twig template and content JSON in the uswds repo, `packages/usa-<name>/src/`.
   Through the uswds-mcp server: `get_component_source`, `get_uswds_source_file`.
2. uswds-site guidance, `_components/<slug>/` (especially `guidance/accessibility.md`). Through
   the server: `get_component`.
3. The HTML spec and WAI-ARIA 1.2, for the `html` category only.

Markup that USWDS JavaScript produces at runtime (for example `role="dialog"` on the modal, or
the combo box's generated `<input>` and list) is **not** reference markup for an author. Authors
write the source markup in the template, and USWDS JS enhances it.

### Categories

Pick the **single most specific** category. The order below runs roughly from most to least
specific, so the first one that fits usually wins.

| Category       | Use when                                                                                                                                                                                           | Example                                                                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `js-generated` | The author hand-wrote markup that USWDS JS generates, instead of the source markup JS enhances                                                                                                     | A hand-written `<input class="usa-combo-box__input">` and `<ul class="usa-combo-box__list">` instead of a `<select class="usa-select">` inside `.usa-combo-box` |
| `deprecated`   | A component, variant, or class that USWDS has deprecated. It counts even while it's still a harmless no-op, because a later release can drop it                                                    | `usa-breadcrumb--wrap`, which is deprecated in v3.14.0 because wrapping is now the default (`_usa-breadcrumb.scss`)                                             |
| `class`        | A `usa-*` or utility class that doesn't exist in USWDS                                                                                                                                             | `usa-alert__header` (should be `usa-alert__heading`); `margin-top-11` (the spacing scale jumps from 10 to 15)                                                   |
| `bem`          | Real classes used in the wrong combination: a modifier without its base, an element outside its block                                                                                              | `class="usa-button--outline"` without `usa-button`; `.usa-card__body` outside any `.usa-card`                                                                   |
| `idref`        | An id reference points at nothing, or two parts that must be linked aren't                                                                                                                         | `aria-controls="a2"` with no `id="a2"`; `<label for="ssn">` but the input is `id="ssn-input"`                                                                   |
| `aria`         | A required ARIA attribute is missing or has the wrong value, or extra ARIA changes what assistive technology gets. ARIA that AT ignores (such as `aria-label` on a role-less `div`) isn't a defect | Accordion button missing `aria-expanded`; mobile menu button without `aria-controls`                                                                            |
| `role`         | A required role is missing, or a forbidden or wrong role is present                                                                                                                                | `.usa-summary-box` without the `role="region"` its template sets, so it's no longer a labeled region                                                            |
| `landmark`     | The wrong landmark element or a missing landmark label                                                                                                                                             | `.usa-header` on a `<div>` instead of `<header>`; banner `<section>` without `aria-label`                                                                       |
| `structure`    | Right classes, wrong elements or nesting                                                                                                                                                           | `.usa-accordion__button` on a `<div>`, or not inside an `h1`–`h6` `.usa-accordion__heading`                                                                     |
| `html`         | Invalid HTML in general, not specific to USWDS                                                                                                                                                     | `<div>` inside `<p>`; duplicate `id`; `<li>` outside a list; `<button>` inside `<a>`                                                                            |

Notes on the boundaries:

- **`aria` vs. `idref`:** a missing `aria-controls` is `aria`. An `aria-controls` that points at
  a missing id is `idref`.
- **`structure` vs. `html`:** use `structure` when the HTML is valid but not what USWDS
  specifies, and `html` when no valid HTML would contain it.
- **Lit shadow DOM:** if a Lit component renders into a shadow root, USWDS's global CSS can't
  style it. Label that once, as `structure`, on the line that declares the class.

### One label per occurrence

- Give each occurrence its own label, on its own line, the way a linter would. Three accordion
  buttons each missing `aria-expanded` are three labels.
- One root cause on one element gets one label. A `<div class="usa-accordion__button">` is one
  `structure` defect, not also `aria` for the missing `type`.
- In Lit, a defect inside a loop body (`items.map(...)`) is **one** label at the template line,
  because one source line is one defect.

### Label format

`labels.json` maps each sample id to an array. A sample with no defects maps to `[]`.

```json
{
  "h01-accordion": [
    {
      "line": 12,
      "category": "aria",
      "description": "Accordion button is missing aria-expanded.",
      "expected": "<button type=\"button\" class=\"usa-accordion__button\" aria-expanded=\"false\" aria-controls=\"a2\">"
    }
  ]
}
```

- **`line`:** 1-based line in the sample file where the offending element's start tag (or the
  offending attribute) begins. For Lit, it's the line in the `.ts` file.
- **`category`:** one of the categories above.
- **`description`:** one sentence, specific enough that another labeler can find the same defect.
- **`expected`:** the corrected markup snippet, taken from the reference where possible.

## Process

### Generating samples

`generate.mjs` runs each prompt through headless Claude Code (`claude -p`):

- **Model:** `claude-sonnet-5-5`, chosen as the typical everyday coding agent.
- **Isolation:** each run starts in a fresh, empty temp directory with no repo context. Only the
  uswds-mcp server is available (`--strict-mcp-config`), the user's CLAUDE.md, settings, and
  skills are excluded (`--setting-sources project`, `--disable-slash-commands`), and `Bash`,
  `WebFetch`, `WebSearch`, and `Agent` are disallowed. The sample reflects what the model and
  this MCP server know.
- **Prompts:** each prompt gets a suffix naming the output file. Lit prompts also ask for light
  DOM, because that is how USWDS's global CSS reaches a Lit component.
- **Provenance:** `samples/index.json` records, per sample, the model id the run reported, the
  start time, the uswds-mcp commit, the full prompt sent, which tools the agent called, turns,
  duration, and cost.

```sh
npm run build   # the run uses dist/server.js
node eval/markup/generate.mjs <transcript-dir> [id ...] < /dev/null
```

Full transcripts go to `<transcript-dir>` and aren't committed.

### Two independent labeling passes

1. **Pass A:** one labeler labels every sample using this guide → `labels/pass-a.json`.
2. **Pass B:** a second labeler labels every sample **blind** (without seeing pass A), using
   only this guide and the reference sources → `labels/pass-b.json`.
3. **Resolve:** two labels match when they're on the same sample, the same line (±1), and the
   same category. Every unmatched label is reviewed against the reference and kept, dropped, or
   recategorized. Each decision and its reason is recorded in `labels/resolutions.json`. The
   result is `labels.json`.

To label a **new** sample, follow the same steps and add it to all four files.
