# Results: does the validator in the agent loop cut USWDS markup defects?

- **Measured:** 2026-10-18 to 2026-10-19
- **Hypothesis (epic #32):** running the validator in the agent loop cuts USWDS markup defects in
  agent output by at least 70%, at ≥95% precision, with zero errors on USWDS's reference renders.
- **Conditions:** the [baseline](baseline.md) (no validator), and a rerun of the same 40 prompts
  with the same model (`claude-sonnet-5-5`) and the validator in the loop: the `validate_markup`
  MCP tool plus the Claude Code hook from #57. The hook lets the agent continue after 3 failing
  validations of a file. Prompts weren't changed.
- **Labels:** both sets were labeled with the same guide and the same two-pass process
  ([README](README.md#labeling-guide)). The second labeler never had access to the validator.

## Conclusion

**The hypothesis is not met.** Defects per sample went from 0.575 to 0.650, not down by 70%. Precision
at error level is 100% (13/13) on the baseline after the #101 fixes, but that figure is fitted:
the fixes were diagnosed against the same 40 samples, and 13 of 13 correct predictions on 40
samples puts the 95% confidence lower bound near 77%, so it doesn't establish the 95% target. The
strict figure before the fixes was 18.6% (8/43). Precision on the rerun is not measured at error
level: the validator made no error-level predictions there (0/0), so "no error-level false
positives" is true but says nothing about precision. And it catches too few of the defects agents
make for the loop to cut their number.

The run shows the mechanism clearly. With the validator in the loop, **agents fixed every
error-level finding**: no error remains in any of the 40 rerun samples. **None of the 26 defects
left is one the validator reports as an error.** The loop removed what the validator can see and
nothing else. Recall, not precision or agent compliance, is the limit.

Follow-up sub-issues: #103 (recall gaps), #104 (repeated trials with variance), and #105 (Lit
composition warnings). #58 stays open until a rerun after #103 and #104.

## Defect rate

| Measure                        | Baseline (no validator) | Validator in the loop |
| ------------------------------ | ----------------------: | --------------------: |
| Defects (per occurrence)       |                      23 |                    26 |
| **Defects per sample, mean**   |               **0.575** |             **0.650** |
| Samples with at least 1 defect |                12 (30%) |              13 (32%) |
| HTML samples: defects/sample   |                   0.600 |                 0.567 |
| Lit samples: defects/sample    |                   0.500 |                 0.900 |
| Cost of the 40 runs            |                   $2.53 |                 $2.97 |
| Agent turns, total             |                     184 |                   237 |

A 70% cut needed a mean of at most 0.17. The difference between the two runs (+3 defects) is
within what one 40-sample run per condition can't distinguish from noise: several samples that
were clean in the baseline gained unrelated defects in a fresh generation (h10, h15, l02, l04,
l10). #104 measures that variance.

### By category

| Category       | Baseline | Validator in the loop | What happened                                                                                                                               |
| -------------- | -------: | --------------------: | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `class`        |        7 |                     1 | **Removed by the loop.** The one left is a class built inside a Lit expression, which the validator treats as dynamic                       |
| `landmark`     |        1 |                     0 | Removed                                                                                                                                     |
| `role`         |        4 |                     5 | The 4 `role="presentation"` overflow items were fixed; 5 new role findings (`role="alert"` missing on error messages, an alert role choice) |
| `aria`         |        0 |                     5 | 4 are the same overflow items: the fix removed the role but didn't add the `aria-label` the template uses (see below)                       |
| `structure`    |        9 |                    13 | Megamenu columns, the small search icon, and the slim footer contact info recur; social link icons and others are new                       |
| `js-generated` |        1 |                     1 | Recurs (l09); it's a warning, and agents continued                                                                                          |
| `bem`          |        1 |                     1 | Recurs (l10); the class is in a Lit expression                                                                                              |

**One regression the validator caused:** `role-contract` told agents that the pagination overflow
item "must not have role="presentation"". All four agents removed the role, but the spec's
`expected` snippet didn't include the template's `aria-label`, so they left the item unnamed. A
role defect turned into an ARIA defect. #103 adds the `aria-label` to the spec, so the message
shows the full fix.

### Agent behavior

- The agent called `validate_markup` on its own in 37 of 40 runs, without prompt changes.
- The hook reported errors in 9 runs, and the agent fixed them every time. h09 used all 3 allowed
  failures; its final file still has no errors.
- No error-level finding remains in the final samples, so agents act on errors. Warnings were
  sometimes left (the `js-generated` and Lit composition warnings).

## Validator precision and recall

`npm run eval:markup [samples-dir] [labels-file]` validates every sample and matches findings to
labels by category and line. "Strict" matches within one line of the label. "Start tag" also
matches anywhere inside the label's multi-line start tag, since a rule may point at the offending
attribute. Both are reported because the second was added during this evaluation.

### On the baseline samples (labels.json)

Before and after the false-positive fixes in #101, which were diagnosed from this run:

| Matching  | Predictions       | Before #101           | After #101               |
| --------- | ----------------- | --------------------- | ------------------------ |
| strict    | errors            | 18.6% (8/43) / 34.8%  | **100% (13/13)** / 56.5% |
| strict    | errors + warnings | 13.1% (11/84) / 47.8% | 26.0% (13/50) / 56.5%    |
| start tag | errors            | 18.6% (8/43) / 34.8%  | 100% (13/13) / 56.5%     |
| start tag | errors + warnings | 14.3% (12/84) / 52.2% | 28.0% (14/50) / 60.9%    |

Cells are precision / recall. **Error-level precision meets the ≥95% target. Warning-level
precision doesn't**, and it isn't reported as if it did. 31 of the 36 remaining warning-level
false positives are Lit "this part's block may be in another template" warnings, kept as warnings
on purpose (#105). The other 5 are `xlink:href`, a USWDS deprecation (`_notifications.scss:202`)
that the labeling guide's `deprecated` category doesn't cover, because it names classes and
components, not attributes. They're counted as false positives here, against the original labels.
#104 settles the guide wording.

### On the rerun samples (labels-validated.json)

| Matching  | Predictions       | Precision   | Recall      |
| --------- | ----------------- | ----------- | ----------- |
| strict    | errors            | n/a (0/0)   | 0% (0/26)   |
| strict    | errors + warnings | 0% (0/32)   | 0% (0/26)   |
| start tag | errors + warnings | 3.1% (1/32) | 3.8% (1/26) |

As expected after the loop, nothing the validator reports as an error is left. All 32 remaining
findings are warnings, and 31 of them are the Lit composition warnings.

### Re-scored on the reduced stack (2026-10-28)

Everything above was measured with the larger rule set. The Lit frontend, and the landmark,
JS-generated-markup, deprecated-class, multi-version, drift, anatomy-export, SARIF and weekly
upstream work were later dropped from the stack. Re-scoring the same samples (no new agent run)
with `npm run eval:markup`:

- **Only the HTML samples can be scored** (30 of 40 samples; 18 of the 23 baseline defects and
  17 of the 26 rerun defects). The `l*` samples are Lit files, which the reduced stack parses as
  HTML, so scoring them reports tokenizer noise rather than the validator's findings.
- Error level, strict matching. Adding warnings changes no number.

| Samples         | Stack   | Precision     | Recall        |
| --------------- | ------- | ------------- | ------------- |
| Baseline (HTML) | full    | 91.7% (11/12) | 61.1% (11/18) |
| Baseline (HTML) | reduced | 83.3% (10/12) | 55.6% (10/18) |
| Rerun (HTML)    | full    | n/a (0/0)     | 0% (0/17)     |
| Rerun (HTML)    | reduced | n/a (0/0)     | 0% (0/17)     |

With the pagination `aria-label` requirement (#103) added:

| Samples         | Stack   | Precision     | Recall        |
| --------------- | ------- | ------------- | ------------- |
| Baseline (HTML) | full    | 73.3% (11/15) | 61.1% (11/18) |
| Baseline (HTML) | reduced | 66.7% (10/15) | 55.6% (10/18) |
| Rerun (HTML)    | full    | 100% (3/3)    | 17.6% (3/17)  |
| Rerun (HTML)    | reduced | 100% (3/3)    | 17.6% (3/17)  |

The rule adds 3 findings on the baseline HTML samples. They sit on pagination overflow items the
labels already count as `role="presentation"` defects, which also lack `aria-label`; the labeling
rule of one label per root cause recorded only the role, so the scorer sees a category mismatch
and counts them as false positives. On the rerun, agents had removed the rejected role and left
the label off, so the rule finds 3 of the 17 remaining defects.

The one baseline defect the reduced stack no longer scores is the identifier's `aria-label` on a
`<div>`, which the landmark rule caught. The reduced stack still reports that line, through
`uswds/component-structure`, but the scorer matches by category, so it counts a miss and a false
positive. No other defect in these samples depended on a dropped rule.

### Golden renders

Zero unexcused errors on every golden render of the committed USWDS version (v3.14.0), enforced
by `npm test`. (Earlier measurements covered v3.13.0 as well, which the reduced stack no longer
carries.)

## Changes made during this evaluation

So the numbers can be traced, here is every change to the validator or the scoring made while
evaluating, and its effect:

| Change                                                                                                                                             | Where | Effect on the baseline numbers                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------- |
| False-positive fixes (Lit composition → warnings, three built-ins off, decorative `role="img"`, `href="#…"` info in fragments, nav and hint specs) | #101  | Error precision 18.6% → 100%                             |
| Sourced false-negative fixes (pagination overflow role, table announcement region)                                                                 | #101  | Error recall 34.8% → 56.5% (with the above)              |
| Start-tag matching in the scorer                                                                                                                   | this  | One extra match (errors + warnings); none at error level |
| Error-only precision reported next to errors + warnings                                                                                            | this  | Reporting only                                           |

The #101 fixes were diagnosed against the baseline labels, so their precision gain there is
partly fitted to those 40 samples. The rerun samples are new data: they show no error-level false
positives, but too few defects at error level to say much about recall on new data.

## What was verified, and how

- Both sample sets, their provenance (model, date, server commit, tool calls, hook runs, cost),
  both labeling passes, and the resolution of every disagreement are committed under
  `eval/markup/` (`labels-validated/resolutions.json` for the rerun).
- Pass A on the rerun was labeled by hand against the v3.14.0 templates and committed before pass
  B ran, without running the validator on those samples. Pass B ran with `validate_markup`
  disallowed.
- The scorer has unit tests (`scripts/eval-markup.test.ts`), and the numbers above are its output
  at this commit.
