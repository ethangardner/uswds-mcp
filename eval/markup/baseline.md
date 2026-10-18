# Baseline: USWDS markup defects in agent output

- **Measured:** 2026-10-17
- **Samples:** 40 (30 HTML, 10 Lit), from [`prompts.json`](prompts.json)
- **Generator:** `claude-sonnet-5-5`, with the uswds-mcp server and no validator
- **Server:** uswds-mcp commit `33f6a03`
- **USWDS ref:** v3.14.0
- **Labels:** [`labels.json`](labels.json), resolved from two independent passes (see
  [Labeling](#labeling))

This is the "before" number for epic #32's hypothesis: running the validator in the agent loop
cuts defects by at least 70%.

## Headline

| Measure                            |          All |    HTML |     Lit |
| ---------------------------------- | -----------: | ------: | ------: |
| Samples                            |           40 |      30 |      10 |
| Defects (per occurrence)           |           23 |      18 |       5 |
| **Defects per sample, mean**       |    **0.575** |   0.600 |   0.500 |
| Defects per sample, median         |            0 |       0 |       0 |
| **Samples with at least 1 defect** | **12 (30%)** | 8 (27%) | 4 (40%) |
| Most defects in one sample         |            5 |       5 |       2 |

**What this means for the hypothesis:** a 70% cut means a mean of at most **0.17** defects per
sample, about 7 defects in total, on a rerun of these prompts with the validator in the loop.

## Defects by category

| Category       | Count | Where                                                                                                                                                                                                                   |
| -------------- | ----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `structure`    |     9 | Megamenu columns without `usa-col` (4, h08); small search button with no icon (h08, h29); table live region out of place (h20); slim-footer contact info on the row (h27); `<a>` used as the show-password toggle (h26) |
| `class`        |     7 | v2-only `usa-social-link--*` modifiers (5, h21); `usa-step-indicator__segment--pending` (l08); `usa-table-container` (l09)                                                                                              |
| `role`         |     4 | `role="presentation"` on the pagination overflow item (h19 ×2, h29, l07)                                                                                                                                                |
| `landmark`     |     1 | `usa-identifier__identity` on a `<div>` instead of a labeled `<section>` (h25)                                                                                                                                          |
| `js-generated` |     1 | Hand-written table sort buttons (l09)                                                                                                                                                                                   |
| `bem`          |     1 | `usa-label--error` on a `<legend>` without `usa-label` (l10)                                                                                                                                                            |
| `aria`         |     0 |                                                                                                                                                                                                                         |
| `idref`        |     0 |                                                                                                                                                                                                                         |
| `deprecated`   |     0 |                                                                                                                                                                                                                         |
| `html`         |     0 |                                                                                                                                                                                                                         |

## What stands out

- **Defects cluster.** Two samples, the extended header (h08) and the big footer (h21), hold 10 of
  the 23 defects. In each one, a single misunderstanding repeats. All 4 full-page samples (h25,
  h26, h27, h29) have at least one defect. Of the 26 single-component HTML samples, 4 do (h08,
  h19, h20, h21).
- **The mistakes are plausible, not random.** The agent reached for real USWDS vocabulary in the
  wrong place: v2 social-link modifiers, layout-grid classes where the component has its own part
  class, `role="presentation"` where the template uses `aria-label`. Only two classes were
  invented outright: `usa-step-indicator__segment--pending` and `usa-table-container`.
- **No ARIA or id-reference defects at all.** A script check over the 30 HTML samples found no
  duplicate ids, and every `aria-controls`, `aria-describedby`, `aria-labelledby`, and `for`
  resolved, and every accordion, banner, and nav button had `aria-expanded`. #45 (`idref`)
  and #46 (`aria-contract`) protect against regressions, but this baseline gives them nothing to
  reduce.
- **Most defects need component knowledge to catch.** Only the 7 `class` defects and 1 `bem`
  defect are within reach of the class rules (#40, #42). The other 15 need component specs
  (`component-structure`, `role-contract`, `landmark-semantics`) or knowledge of USWDS JS: the
  live region has to be `table.nextElementSibling`, and the sort button is generated. So the 70%
  target depends on the spec-driven rules (#43–#53), not just the class vocabulary.
- **The agent used the MCP server in 38 of 40 runs**, mostly a single `get_component` call. The 2
  runs that didn't (h04, l01) produced no defects, so this set can't show whether using the server
  helps.

## Confidence and limits

- **Small sample.** With n = 40, the 95% Wilson interval on "30% of samples have a defect" is
  roughly **18–45%**. A rerun at a 0.17 mean would mean about 7 defects instead of 23, which is
  a big enough gap to detect. A modest improvement, say 20%, would not be distinguishable from
  noise at this size.
- **The ≥95% precision target needs more defects.** Precision measured in #58 is over validator
  reports, but recall is measured against just these 23 labels. One missed defect moves recall by
  about 4 points. #58 should also report results by rule against the mutation suite, which has far
  more cases.
- **One model, one sample per prompt.** Sonnet 5.5 at default settings. The same prompt can come
  out differently on another run. #58 should regenerate with the same `generate.mjs` settings for
  the "after" number, and ideally take 2–3 samples per prompt for both.
- **Both labelers are Claude models.** Pass A was done by Claude (Opus 5.5) in the session that
  built this eval. Pass B was `claude-opus-5-5`, run blind. The passes were independent of each
  other, but not of the model family. A human pass on a subset is the cheapest way to check for
  shared blind spots.
- **Placeholder fragment links aren't labeled.** `href="#parks"` (h09 ×3) and `href="#apply"`
  (h27) point at ids that don't exist. The guide treats them as content, but the planned
  `uswds/idref` rule (#45) checks `href="#…"`. #58 has to decide whether those reports count
  against precision, or whether `idref` should skip non-USWDS fragment links.
- **Judgment calls lean conservative.** When it was unclear whether a deviation changed what a
  user sees, hears, or does, it wasn't labeled (README: "When unsure…"). Examples: the extended
  header's plain links using `usa-nav__link` instead of `usa-nav-link` (h08:78), and search inside
  `usa-nav__secondary` in a basic header (h29:34). If those turn out to matter, this baseline is
  an undercount.

## Labeling

Two independent passes, following the [README](README.md#two-independent-labeling-passes)
process:

| Pass  | Labeler                                                 | Labels | Kept in final | Precision vs. final | Recall vs. final |
| ----- | ------------------------------------------------------- | -----: | ------------: | ------------------: | ---------------: |
| A     | Claude (Opus 5.5), by hand against the templates        |     24 |            22 |                 92% |              96% |
| B     | `claude-opus-5-5` headless, blind, uswds-mcp tools only |     20 |            18 |                 90% |              78% |
| Final | resolved                                                |     23 |               |                     |                  |

- **Agreement:** 17 labels matched on sample, line (±1), and category. Positive agreement is
  2 × 17 / (24 + 20) = **77%**.
- **Disagreements:** 10. Each was checked against the v3.14.0 source and recorded in
  [`labels/resolutions.json`](labels/resolutions.json).
  - Kept from A only (5): megamenu columns ×4, `usa-label--error` on a legend.
  - Kept from B only (1): slim-footer contact info.
  - Dropped from A (2): `aria-label="progress"` on the step indicator. USWDS removed it as
    unnecessary, and AT ignores a name on a role-less `div`. The `aria` row of the guide was
    clarified as a result.
  - Dropped from B (2): the date picker's missing `aria-labelledby` (JS clones the input with its
    id, so `<label for>` still names it), and the live region in l09 (the component announces
    sorting itself).
- **Order:** pass A was committed before pass B's output was opened.

## Cost

| Step                          | Runs | Cost (USD) |
| ----------------------------- | ---: | ---------: |
| Generate samples (Sonnet 5.5) |   40 |      $2.53 |
| Pass B labeling (Opus 5.5)    |   40 |      $4.97 |

Each run's cost is in [`samples/index.json`](samples/index.json). Pass B's costs come from its
transcripts, which aren't committed.
