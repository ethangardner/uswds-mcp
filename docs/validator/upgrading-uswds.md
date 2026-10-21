# Upgrading to a new USWDS release

The validator's reference data is committed per USWDS version (`src/validator/data/<ref>/`). When
USWDS publishes a release, a weekly job prepares the data for it and opens a pull request. A
person reviews the hand-authored parts, the component specs and golden suite policy, before
it merges.

## The weekly job

`.github/workflows/uswds-upstream.yml` runs every Monday and on demand (Actions → USWDS upstream →
Run workflow). It runs `scripts/uswds-upstream.sh`, which:

1. Clones `uswds/uswds` (blobless, with tags) and `uswds/uswds-site`.
2. Picks the newest stable `vX.Y.Z` tag, using the same rule as the MCP server.
3. Exits if `src/validator/data/<tag>/` already exists, or if the `uswds-upstream/<tag>` branch
   does (a review is under way; the job never overwrites commits on it). Most weeks, that's all it
   does. To regenerate, delete that branch first.
4. Otherwise runs `npm run generate:reference -- --ref <tag> --compare <newest committed ref>`
   and `npm test`, capturing failures instead of stopping on them.
5. Opens a pull request on `uswds-upstream/<tag>` containing the new data. The body has the drift
   report and the test summary.

Its token can only write contents and pull requests. You can run the same script locally from the
repository root: `scripts/uswds-upstream.sh ../uswds ../uswds-site`.

### Repository setup

- **Settings → Actions → General → Workflow permissions:** enable "Allow GitHub Actions to create
  and approve pull requests". Without it the job generates the data but can't open the PR.
- **Optional secret `UPSTREAM_PR_TOKEN`:** a personal access token or GitHub App token with
  contents and pull-requests write access. Pull requests opened with the default `GITHUB_TOKEN`
  don't trigger other workflows, so `lint.yml` won't run on them. With this secret set, the job
  opens the PR with it and the lint, format, and test checks run. Without it the job still works
  and falls back to `GITHUB_TOKEN`; run the checks yourself, or push an empty commit to the branch.

## Reviewing its pull request

Expect failing tests. The new ref has no reviewed golden policy yet, so every error in its golden
renders fails, and each one needs a decision.

1. **Read the drift report** in the PR body (the full report is `drift.md` in the PR's files).
   "Specs to review" lists every spec citing a file that changed, or whose package's renders
   changed. "Candidates changed" lists packages whose generated facts moved.
2. **Review the affected specs.** For each, read the changed template or JavaScript at the new
   tag (`git -C ../uswds diff <old> <new> -- <file>`). See the authoring guide in
   [`src/validator/specs/README.md`](../../src/validator/specs/README.md).
3. **Run `npm run specs:diff <package>`.** It compares the spec with facts derived from the new
   golden renders: contradictions are likely spec bugs; missing facts may be worth adding.
4. **Fix the specs, and write the golden policy.** Check out the PR branch.
   - Fix specs where USWDS changed. If a claim now differs between versions, add `since`/`until`
     as the specs README describes.
   - Copy the previous ref's `golden-policy.json` to the new ref and update it. Keep only issues
     that still occur, with their new line numbers, and add new upstream defects or data gaps,
     each with a reason checked against the template. The golden test fails on any unexcused
     error _and_ on any listed issue that no longer occurs.
   - Run `npm test` until it passes.
5. **Merge.** The new ref becomes the default for `validate()`, the CLI, and the MCP tool. Older
   refs stay available with `--uswds-version`.
