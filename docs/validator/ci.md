# Validate USWDS markup in CI

This GitHub Actions job fails a pull request when HTML or Lit files contain invalid USWDS markup.
Actions are pinned by commit SHA, like this repository's own workflows. The CLI isn't published
yet, so the job checks out and builds uswds-mcp next to your code.

```yaml
name: USWDS markup

on:
  pull_request:

jobs:
  uswds-validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@9f698171ed81b15d1823a05fc7211befd50c8ae0 # v6.0.3
      - uses: actions/checkout@9f698171ed81b15d1823a05fc7211befd50c8ae0 # v6.0.3
        with:
          repository: ethangardner/uswds-mcp
          path: .uswds-mcp
          ref: REPLACE_WITH_COMMIT_SHA # Pin to a uswds-mcp commit SHA or release tag.
      - uses: actions/setup-node@48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e # v6.4.0
        with:
          node-version: 24
      - run: npm ci && npm run build
        working-directory: .uswds-mcp
      - run: node .uswds-mcp/dist/cli/uswds-validate.js --max-warnings 0 "src/**/*.html" "src/**/*.ts"
```

- Pin the `ref:` of the uswds-mcp checkout, as with the actions: an unpinned checkout builds
  whatever the default branch holds that day, so new rules could fail your pull requests unannounced.
- Quote the globs so the CLI expands them, and its output order is stable.
- A glob that matches nothing exits 2, so a mistyped pattern fails the job instead of passing it.
- Drop `--max-warnings 0` to fail only on errors. `--reporter json` prints a machine-readable
  report for other tools.

## Annotate pull requests with code scanning

Upload SARIF so findings appear as annotations on the PR diff. Add `security-events: write` to the
job's permissions, then replace the last step with:

```yaml
- run: node .uswds-mcp/dist/cli/uswds-validate.js --reporter sarif "src/**/*.html" > uswds.sarif
- if: always() && hashFiles('uswds.sarif') != ''
  uses: github/codeql-action/upload-sarif@2892aa5e19bbd11bc0cff5427e3b750a04d9e3c2 # v4.38.2
  with:
    sarif_file: uswds.sarif
    category: uswds-validate
```

The validate step still fails the job when it finds errors. `if: always()` runs the upload after that
failure, and the `hashFiles` check skips it when the CLI wrote no report (a bad glob exits 2 with
nothing on stdout).

Code scanning is free for public repositories. Private repositories need GitHub Advanced
Security.
