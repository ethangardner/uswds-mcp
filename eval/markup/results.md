# Results: get_component_markup, with and without

Measured 2026-10-28 and 2026-10-29. 30 HTML prompts × 2 conditions × 3 trials = 180 samples.
Generator `claude-sonnet-5-5`, labeler `claude-opus-5-5`, USWDS v3.14.0. Method and limits are in
the [README](README.md). Reproduce the numbers with `node eval/markup/compare.mjs`.

## Headline

|                                         | Without the tool | With the tool |
| --------------------------------------- | ---------------: | ------------: |
| Samples                                 |               90 |            90 |
| Defects                                 |               81 |            15 |
| **Defects per sample**                  |         **0.90** |      **0.17** |
| Samples with at least 1 defect          |         34 (38%) |      11 (12%) |
| Runs that called `get_component_markup` |                0 |      89 of 90 |
| Generation cost (USD)                   |             4.18 |          5.09 |

Treatment minus control: **−0.73 defects per sample** (a cut of about 81%), 95% bootstrap interval
over prompts **−1.18 to −0.34**. The three trials agree:

| Trial | Without | With |
| ----- | ------: | ---: |
| 1     |    1.00 | 0.20 |
| 2     |    0.80 | 0.17 |
| 3     |    0.90 | 0.13 |

## Defects by category

| Category       | Without | With |
| -------------- | ------: | ---: |
| `structure`    |      29 |    6 |
| `class`        |      25 |    2 |
| `aria`         |      15 |    2 |
| `role`         |       8 |    3 |
| `bem`          |       1 |    2 |
| `landmark`     |       2 |    0 |
| `js-generated` |       1 |    0 |

## Where the difference sits

Defects cluster on a few prompts. Without the tool, the big footer (13 defects over three trials),
the extended header (9), the radio group (9), search results page (14) and pagination (6) account
for most of them. With the tool, what remains is mostly on the full-page prompts: search results
page (5), sign-up page (4), landing page (2), sign-in page (1).

One prompt went the other way: the text input with an error (`h10`) had 0 defects without the tool
and 2 with it, both for an error message without the `role="alert"` that the `usa-input`
error-state template sets.
The cause was in the tool, found afterwards: the base `usa-input` render is the default state, and
the error markup exists only in the `usa-input--showcase` variant, which the tool could not select
by suffix. Selecting `--` variants by suffix was fixed in #115 after these runs, so the figures
above are from before the fix and have not been re-measured. About a dozen templates (disabled and
aria-disabled states, and `usa-input`'s error) render their states only from Storybook story
arguments, which the generator does not supply.

## What this does and doesn't show

- The tool was called in 89 of 90 treatment runs, so the effect is not "agents ignored it".
- Under this labeling, agents given the tool copied USWDS's render and left fewer deviations from
  it. Part of that is by construction, since the labeler judges against the same templates.
- Not tested: other models, non-HTML output, other prompts, or heading levels and the single-h1
  rule on their own.
