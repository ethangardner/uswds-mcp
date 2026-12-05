# Does get_component_markup reduce defects in agent-written markup?

A with/without comparison for issue #111. An agent writes USWDS markup from the same 30 prompts
under two conditions, a labeler that isn't told the condition counts the defects, and
`compare.mjs` reports defects per sample. Results are in [`results.md`](results.md).

| File                                                     | What it is                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [`prompts.json`](prompts.json)                           | 30 plain-HTML prompts, one component or page each                                                            |
| `samples/<condition>/t<N>/<id>.html`                     | One agent output per prompt, per trial (3 trials)                                                            |
| `samples/<condition>/t<N>/index.json`                    | Per sample: model, date, full prompt, tool calls, turns, duration, cost, the condition, and the server build |
| `labels/<condition>/t<N>.json`                           | The labels for those samples, each with a sha256 of its sample                                               |
| [`generate.mjs`](generate.mjs), [`label.mjs`](label.mjs) | Produce the samples and labels                                                                               |
| [`compare.mjs`](compare.mjs)                             | Defects per sample, tool adoption, and a bootstrap interval                                                  |
| [`headless.mjs`](headless.mjs)                           | Shared plumbing for driving headless Claude Code                                                             |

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

Judge against USWDS **v3.14.0**. Use these sources, in this order:

1. The component's Twig template and content JSON in the uswds repo, `packages/usa-<name>/src/`.
   The labeler reads them directly from a v3.14.0 checkout (`USWDS_DIR`, default `../uswds`), not
   through the server, so the reference stays independent of the tool under test.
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

The labels for one sample are a JSON array. A sample with no defects is `[]`.

```json
[
  {
    "line": 12,
    "category": "aria",
    "description": "Accordion button is missing aria-expanded.",
    "expected": "<button type=\"button\" class=\"usa-accordion__button\" aria-expanded=\"false\" aria-controls=\"a2\">"
  }
]
```

- **`line`:** 1-based line in the sample file where the offending element's start tag (or the
  offending attribute) begins, so never past the sample's last line. For Lit, it's the line in the
  `.ts` file.
- **`category`:** one of the categories above.
- **`description`:** one sentence, specific enough that another labeler can find the same defect.
- **`expected`:** the corrected markup snippet, taken from the reference where possible.

## Method

- **Conditions.** `control` is a build of the server without `get_component_markup`; `treatment`
  is a build with it. Nothing else differs, and the prompts never mention the tool.
- **Generator.** `claude-sonnet-5-5` in headless Claude Code (`generate.mjs`). Each run starts in an
  empty temp directory with only the uswds-mcp server, none of the user's CLAUDE.md, settings or
  skills, and `Bash`, `WebFetch`, `WebSearch` and `Agent` disallowed, so a sample reflects what
  the model and the server know.
- **Labeler.** `claude-opus-5-5` (`label.mjs`), one fresh run per sample, given only the labeling
  guide above, the sample, the uswds-mcp tools, and read-only `Read`, `Glob` and `Grep` scoped to
  the uswds v3.14.0 checkout (`label.mjs` refuses any other tag). It isn't told which condition
  produced the sample, and it has no shell and no path to the samples' `index.json`, which records
  the condition. The sample itself can still hint at it (see [Limits](#limits)).
  Every sample is labeled with the treatment server, so both conditions get the same labeler.
- **Analysis.** `compare.mjs` reports defects per sample, the share of samples with a defect, and
  how many runs called the tool. Both differences get a percentile bootstrap interval over prompts
  (5,000 resamples, seed 1): trials of one prompt are not independent, because defects cluster on
  a few prompts. The interval covers prompt sampling only; labels are taken as fixed. A sign test
  over prompts (did each prompt's mean defects go down, up, or stay the same) gives the direction
  without depending on how many labels one mistake earns.

### Running it

```sh
# Two builds of the server. Control: main after #113, the last commit without the tool.
# Treatment: this checkout. Rebuild right before generating; each sample records the build.
git worktree add --detach ../uswds-mcp-control 2cb5634
(cd ../uswds-mcp-control && ln -s "$PWD/../uswds-mcp/node_modules" node_modules && npx tsc)
npm run build

export CONTROL_DIST=$PWD/../uswds-mcp-control/dist TREATMENT_DIST=$PWD/dist
for t in 1 2 3; do
  for arm in control treatment; do
    ARM=$arm TRIAL=$t node eval/markup/generate.mjs /tmp/transcripts/$arm-$t < /dev/null
    ARM=$arm TRIAL=$t node eval/markup/label.mjs /tmp/transcripts/$arm-$t-label < /dev/null
  done
done
node eval/markup/compare.mjs
```

Both scripts skip a failed item and exit non-zero, so rerun them for the ids that are missing
(pass the ids after the transcript directory; an id that doesn't exist is an error). A run that
hasn't finished after 20 minutes is killed and counts as failed. Each finished item is saved to
`index.json` or the labels file right away, so an interrupted run keeps what it finished.
`compare.mjs` throws rather than reporting when:

- a sample has no labels, so it is never counted as clean;
- a sample changed after it was labeled (labels carry a sha256 of the sample), so regenerate means
  relabel;
- a condition lacks a prompt or trial, or has an extra or repeated one.

`label.mjs` accepts only a JSON array whose elements have an integer `line` within the sample and
a category from the guide. It stores each sample's array in `labels/<condition>/t<N>.json` under
the sample id, as `{ sha256, labels }`. Transcripts are not committed.

The committed samples were generated before `generate.mjs` was last changed. They record the
condition as `mcpServerCommit` (`control` or `treatment`, not a commit) and a `format` field, and
nothing about the build. The script now writes `arm` and `server: { commit, dirty, builtAt }`,
where `builtAt` is when `dist/server.js` was built, since a `dist` older than the checkout's last
commit doesn't contain it.

## Limits

- **One labeling pass per sample**, not two passes plus resolution, and no agreement check. Label
  noise should hit both conditions equally, but absolute counts are not comparable to a
  differently labeled set.
- **The labeling isn't fully blind.** The labeler isn't told the condition, but treatment samples
  often keep USWDS's sample text and ids (`a1`, `a2`, …), so it can often guess. It also has
  `get_component_markup`, the tool treatment agents copied from, so it can compare a sample with
  exactly what was copied. A cheap check, not yet run: a second labeler on the control server
  re-labels a stratified ~30-sample subset, and agreement is reported.
- **The defect count depends on the counting rule.** One label per occurrence means one mistake
  repeated is counted each time (five social links with one wrong class are five labels), and
  five prompts hold 51 of the 81 control defects. The direction is well supported (sign test over
  prompts); the size of the cut leans on this rule.
- **The committed labels used a different reference path.** They were made against the 77c744f
  build (#159), where the labeler read the Twig templates through two source-file tools that
  #155 later removed. Labels made with the current `label.mjs` read
  the same templates from the checkout, but they aren't a like-for-like rerun of that labeler.
- **The reference is shared with the tool.** The labeler judges against USWDS's templates, and
  `get_component_markup` serves renders of those same templates. Copying the render is correct by
  construction, so the gap is partly "matches the reference" and partly "wrong in a way a user
  would notice". The two are not separated.
- **HTML only, one generator model, one prompt set**, three trials per condition. The trials reuse
  the same prompts, so their agreement shows generation is stable, not that the result
  generalizes.
- **The committed treatment build isn't recorded.** It was this branch as of 2026-10-28 evening.
  Both heading-guidance commits (#111) were committed before generation started, but whether
  `dist` was rebuilt with them isn't known. The later change to variant resolution and the tool's
  descriptions (#111, 2026-11-04) is not in it.
- **Heading levels and the single-h1 rule are not measured separately.**
