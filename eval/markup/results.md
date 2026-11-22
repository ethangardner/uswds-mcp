# Results: the cut server against the full one (#159)

Does the 8-tool server from epic #154 keep the markup accuracy the 21-tool server had? This is a
non-inferiority check. The margin, agreed on 2026-11-19 before the runs: the cut is
non-inferior if the upper bound of the 95% interval for defects per sample (after minus before)
is at most **+0.10**.

The #111 comparison (with against without `get_component_markup`) is in
[`results.md` at `5aff824`](https://github.com/ethangardner/uswds-mcp/blob/5aff82472cf648e2eac037d477d5dbfec118ca3f/eval/markup/results.md).
These samples and labels replace that set.

30 HTML prompts × 2 builds × 3 trials = 180 samples. Generator `claude-sonnet-5-5`, labeler
`claude-opus-5-5`, Claude Code 2.1.330, USWDS v3.14.0. Method and limits are in the
[README](README.md). Reproduce the numbers with `node eval/markup/compare.mjs`. In the files,
`control` is **before** and `treatment` is **after**.

## How to read these results

**The question.** Cutting tools could make agents write worse markup. This eval doesn't try to
show the cut makes markup better. It checks that the cut doesn't make it meaningfully worse.
That's called a non-inferiority check.

**What's counted.** An agent writes one HTML file per prompt. A labeler (a separate Claude run
that isn't told which build wrote the file) marks each **defect**: a place where the markup
differs from USWDS's reference in a way a user would see, hear, or use differently. Formatting and
wording don't count. The [labeling guide](README.md#labeling-guide) has the full rules.
**Defects per sample** is the total defects divided by the number of files. Lower is better, and
0.12 means about one defect for every eight files.

**After minus before.** The main number is the after build's defects per sample minus the before
build's. Negative means the cut had fewer defects, positive means more. Zero means no change.

**The 95% interval.** With 30 prompts, the difference would come out a bit different with
different prompts. The interval is the range of differences that are plausible given that. It
comes from a bootstrap: draw 30 prompts at random from these 30, with repeats, recompute the
difference, and do that 5,000 times. The interval is the middle 95% of those results. It resamples
whole prompts, because the three trials of one prompt tend to fail the same way.

**The margin and what "met" means.** Before running, we agreed the cut is acceptable if the
interval's upper end (the worst plausible case) is at most +0.10 defects per sample, about one
extra defect per ten files. Read the upper end against that line:

| Upper end of the interval | Reading                                                      |
| ------------------------- | ------------------------------------------------------------ |
| at most +0.10             | Non-inferior: the cut doesn't make markup meaningfully worse |
| above +0.10               | Not shown: the cut might make markup meaningfully worse      |

Meeting the margin is not proof that the two builds are equally good. It rules out a worse
result larger than the margin, at this sample size, under this labeling.

**The sign test.** This ignores how many defects there were and asks, prompt by prompt, whether
the after build did better, worse, or the same. The **p-value** is how surprising that split would
be if the cut made no difference. Under about 0.05 is usually read as a real difference. Here
most prompts tie at zero defects, so the sign test has little to work with.

**Adoption.** The tool can only help if the agent calls it. "Runs that called
`get_component_markup`" and "runs that called no uswds-mcp tool" show how often agents used the
server. Fisher's exact test asks whether a gap like 9 against 0 is likely by chance. A small
p-value (0.003 here) says it probably isn't.

**What these numbers can't tell you.** Labels come from one model run per sample, without a
second labeler to check them. The labeler judges against the same templates the tools serve, so a
low defect rate partly reflects copying those templates. See [Limits](README.md#limits).

## Builds

| Arm                 | `server.commit` | `dirty` | `builtAt`                  | Tools | `tools/list` characters |
| ------------------- | --------------- | ------- | -------------------------- | ----: | ----------------------: |
| before (`control`)  | `77c744f`       | false   | `2026-11-22T04:25:19.687Z` |    21 |                  12,968 |
| after (`treatment`) | `5aff824`       | false   | `2026-11-22T04:25:27.169Z` |     8 |                   5,568 |

The before build read the sibling checkouts (`uswds` at v3.14.0, `uswds-site` at `ff93f88`).
The after build reads the same commits from the pinned forks, fetched into its cache (#161).

Generated 2026-11-22 04:25–04:38 UTC. Before and after were run back to back for each trial.
Every sample was labeled by the **before** build, so both arms had the same labeler tools, and
from one worktree, so both arms had the same labeling guide.

## Headline

|                                         |   Before |    After |
| --------------------------------------- | -------: | -------: |
| Samples                                 |       90 |       90 |
| Defects                                 |       14 |       11 |
| **Defects per sample**                  | **0.16** | **0.12** |
| Samples with at least 1 defect          |   8 (9%) |   7 (8%) |
| Runs that called `get_component_markup` | 87 of 90 | 77 of 90 |
| Runs that called no uswds-mcp tool      |  0 of 90 |  9 of 90 |
| Generation cost (USD)                   |     5.07 |     4.77 |
| Mean turns per run                      |      5.0 |      4.5 |
| Mean duration per run (s)               |     13.8 |     13.5 |

**Margin: met.** After minus before is **−0.033 defects per sample**, 95% bootstrap interval over
prompts **−0.100 to +0.033**. The upper bound, +0.033, is below +0.10. The share of samples with
at least one defect changes by −0.011 (−0.056 to +0.033).

**Direction:** 4 prompts had fewer defects after the cut, 2 had more, and 24 were tied (sign test,
two-sided, p = 0.69). Most prompts have no defects in either arm, so this says little either way.

By trial (the trials reuse the same prompts, so this is not an independent replication):

| Trial | Before | After |
| ----- | -----: | ----: |
| 1     |   0.23 |  0.23 |
| 2     |   0.17 |  0.07 |
| 3     |   0.07 |  0.07 |

## Adoption dropped

Accuracy held, but agents used the server less. In 9 of the 90 after runs the agent wrote the file
without calling any uswds-mcp tool. No before run did that (Fisher's exact, two-sided,
p = 0.003). The server connected in those runs and its 8 tools were listed; the agent didn't
load or call them.

| No-tool runs (after)                                                                                                                        | Defects |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------: |
| `h29-page-search-results/t1`                                                                                                                |       4 |
| `h25-page-signup/t1`                                                                                                                        |       1 |
| `h20-table-sortable/t3`                                                                                                                     |       1 |
| `h05-buttons/t1`, `h05-buttons/t3`, `h11-checkbox-tile/t2`, `h17-side-nav/t2`, `h23-step-indicator/t3`, `h30-character-count-file-input/t3` |       0 |

Those 9 runs hold 6 of the 11 after defects (0.67 per sample). The other 81 after runs hold 5
(0.06 per sample). The headline is non-inferior even though about one run in ten skipped the
tools, partly because most of the skipped prompts are easy enough that guessing cost nothing
here.

The cause isn't known. One difference is what the agent sees before it loads any tool: the before
build lists 21 tool names (`list_components`, `get_setup`, `get_component_source`, …) and the
after build lists 8. A shorter list may make the agent less likely to look the tools up. That's a
hypothesis, not a finding. #168 tracks it, starting with a rerun of those prompts on both builds
to see whether the gap repeats.

The other 4 after runs without `get_component_markup` used `get_template_markup` or
`get_pattern` (the sign-in page and the address form), as 3 before runs did.

## Defects that differ

| Prompt                           | Before | After | What                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | -----: | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `h29-page-search-results`        |      8 |     6 | Both: search wrapped in `usa-nav__secondary` in a basic header, and the small search button without its icon. Before only: a Previous link on page 1, and an `alt=""` search icon. After only, both in the no-tool run: a mobile-nav close button with no accessible name, and `role="presentation"` on the pagination overflow item |
| `h25-page-signup`                |      2 |     1 | Slim footer contact layout (all three)                                                                                                                                                                                                                                                                                               |
| `h17-side-nav`                   |      1 |     2 | The section link that holds the current page is missing `usa-current` (all three)                                                                                                                                                                                                                                                    |
| `h20-table-sortable`             |      0 |     1 | The sort announcement live region sits outside the table container (no-tool run)                                                                                                                                                                                                                                                     |
| `h27-page-landing`               |      1 |     0 | Slim footer contact layout                                                                                                                                                                                                                                                                                                           |
| `h30-character-count-file-input` |      1 |     0 | `usa-heading` on the `h1`, a class v3.14.0 doesn't have                                                                                                                                                                                                                                                                              |

`h26-page-signin` had 1 in each arm (slim footer contact layout).

By category, before: `structure` 12, `aria` 1, `class` 1. After: `structure` 6, `class` 2,
`aria` 1, `role` 1, `bem` 1.

## h10, text input with error

0 defects on both builds in all 3 trials, and `get_component_markup` was called in all 6 runs.
In #111, h10 had 2 defects with the tool (an error message without `role="alert"`). Both builds
include the #115 fix for selecting `--` variants by suffix, and this result is consistent with it
working.

## Labeling

180 labels; the labeler runs cost $20.78 in all, including the failed attempts below.

- **Usage limit:** the first labeling pass hit the account's 5-hour usage limit after 27 samples.
  The next 150 runs returned HTTP 429 without labeling anything. They were run again after the
  limit reset, about 4.5 hours after generation.
- **Format retries:** 9 samples got a reply with a sentence ("I checked …") before the JSON
  array, which `parseLabels` rejects. Each was relabeled by a fresh run, and the first valid reply
  was kept whatever it said. `h27-page-landing` (before, t1) took three runs. Before had 5 of
  these, after 4. All but one (side navigation) were page or header prompts.

## What this does and doesn't show

- The cut didn't add defects under this labeling, within the agreed margin.
- Defect counts are low in both arms (14 and 11), and one prompt (search results) holds 14 of the
  25, so the interval is wide relative to the counts.
- The adoption drop is the result to act on. Accuracy came from the runs that used the tools, and
  fewer runs used them after the cut.
- One labeling pass, no agreement check. The labeler judges against the same templates the agents
  copied, so part of the low defect rate is by construction (see [Limits](README.md#limits)).
- Not tested: other models, non-HTML output, usage guidance, language and region guidance, and
  design tokens.
