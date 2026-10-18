# Validator reference data

Generated, committed facts about USWDS, one directory per ref (`v3.14.0/`, …). Committing them
means the validator and CLI work without a USWDS clone, and any result can be reproduced from this
repo alone. See [ADR 0001](../../../docs/adr/0001-markup-validator.md).

| Path                           | What                                                                                  | Made by                     |
| ------------------------------ | ------------------------------------------------------------------------------------- | --------------------------- |
| `<ref>/golden/<pkg>/<id>.html` | Golden renders: each USWDS Twig template rendered with each content JSON variant     | `npm run generate:reference` |
| `<ref>/golden/index.json`      | `{ ref, commit, entries: [{ id, package, template, contentFile, variant, kind, sha256 }], failures }` | `npm run generate:reference` |
| `<ref>/meta.json`              | `{ ref, commit }`                                                                     | `npm run generate:reference` |
| `<ref>/classes.json`           | `usa-*` class vocabulary: `blocks` (BEM elements/modifiers per block), sorted `all`, per-class `sources` (`scss`, `golden`, `css`), `unresolved` interpolated selectors for a human to check, and `utilities` from the compiled CSS with `utilitySource` provenance | `npm run generate:reference` |
| `<ref>/golden-policy.json`     | Golden suite policy: excluded demo pages and known upstream issues, each with a reason | Hand-reviewed               |

## Regenerating

Needs a uswds clone at `USWDS_SOURCE_ROOT` (default `../uswds`) with tags fetched. The checked-out
branch doesn't matter: the generator extracts `packages/` at the ref with `git archive`.

```sh
npm run generate:reference -- --ref v3.14.0   # omit --ref for the latest stable tag
npm run generate:reference -- --ref v3.13.0   # older refs sit side by side
npm run generate:reference -- --ref v3.14.0 --compare v3.13.0   # also writes drift.json/drift.md
```

The generator also downloads `@uswds/uswds@<version>` from npm, verifies the tarball against the
registry's `dist.integrity` (sha512), and reads `dist/css/uswds.css`: the ground truth for which
classes exist under default theme settings. Verified tarballs are cached in
`node_modules/.cache/uswds-mcp/`, so later runs work offline.

Output is byte-identical across runs (no timestamps), so `git diff` shows only real upstream
changes. The command exits 1 if any template fails to render; failures are listed in
`golden/index.json`, never dropped. It throws if a content JSON file is neither paired with a
template by name (`<name>.json`, `<name>~<v>.json`, `<name>--<v>.json`) nor listed in
`USWDS_DATA_MAP` in `src/validator/generate/render-golden.ts`; pair or ignore it there.

## Drift reports

`--compare <old ref>` also writes `<ref>/drift.json` and `drift.md`: renders, classes, and
JS-generated classes added, removed, or changed; the specs to review (any spec citing a file that
changed between the refs, or whose package's renders changed); and the golden and spec-mutation
suites run against the new ref. `drift.md` is written to be pasted into a regeneration PR.

## Runtime loading and drift

`loadReferenceData(ref?)` in `src/validator/data.ts` reads `<ref>/meta.json` and `classes.json`
(newest ref by default). `npm run build` copies everything except golden renders and the policy to
`dist/validator/data/` (`scripts/copy-data.ts`), so nothing reads `src/` at runtime.

`src/validator/data.test.ts` checks every golden `sha256` and, when a uswds clone exists at
`USWDS_SOURCE_ROOT`, regenerates the newest ref into a temp dir and compares it byte for byte.
Without a clone (CI), the drift check is skipped; the weekly job (#62) covers it.

## Golden suite policy

Every golden render must produce zero errors (`src/validator/golden.test.ts`), except:

- **`excluded`**: documentation demo pages that aren't components.
- **`knownIssues`**: `{ file, ruleId, lines, reason }` for real upstream defects or data gaps. Only
  those messages on those lines are excused, so a new regression still fails. The test also fails
  when a listed issue stops occurring, so the list can't go stale.

When a regeneration changes golden output, re-run `npm test`. Treat each new failure as either a
validator false positive (fix the rule) or a confirmed upstream issue (add it here, with a reason
checked against the template).
