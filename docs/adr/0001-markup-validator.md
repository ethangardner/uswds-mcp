# ADR 0001: USWDS markup validator

- **Status:** Accepted
- **Date:** 2026-10-17
- **Issue:** #33 (epic #32)
- **USWDS ref measured:** `v3.14.0`

## Context

Agents that use this MCP server read USWDS docs and source, then write markup. Nothing checks
whether that markup is real USWDS. The mistakes are plausible ones: invented classes
(`usa-alert__header`), a modifier with no base class, `aria-controls` pointing at an id that
doesn't exist, a `<div>` where USWDS uses `<button type="button">`, or hand-written markup that
USWDS JavaScript is supposed to generate.

Epic #32 adds a deterministic validator. Given the same input and the same USWDS ref, it always
returns the same result, and every message has a line and column. The rest of the epic rests on
two assumptions, and this ADR records the spike that tested them:

1. USWDS's Twig templates can be rendered outside the USWDS build. The renders become the
   "golden" reference markup.
2. html-validate can host USWDS-specific rules, along with a preprocessor for Lit templates that
   keeps positions correct.

Both held. Measurements are in [Spike measurements](#spike-measurements).

## Decision

### Engine: html-validate plus a `uswds` plugin

- The core is an html-validate plugin named `uswds`, with rules `uswds/<name>` and a
  `uswds:recommended` preset. It's loaded in-process with
  `new HtmlValidate(new StaticConfigLoader({ plugins: [plugin], extends: [...] }))`. Exposing it
  as a plugin keeps the option to publish it later.
- html-validate's built-in rules already cover the HTML side: content model, `no-dup-id`, ARIA
  misuse, `prefer-native-element`, and `wcag/*`. `uswds:recommended` extends
  `html-validate:recommended` and turns off or tunes the built-in rules listed under
  [Built-in rules on USWDS's own markup](#built-in-rules-on-uswdss-own-markup).
- Pin `html-validate` to exactly `11.16.1`. It was released 2026-09-27, the newest release at
  least two weeks old. It installs 8.0 MB and has 6 direct dependencies (`ajv`, `kleur`,
  `semver`, `prompts`, `@html-validate/stylish`, `@sidvind/better-ajv-errors`).

### Reference data: generated facts plus hand-authored specs

- **Generated:** the class vocabulary, golden renders, JS-generated markup, and lifecycle status.
  These are mechanical facts read from USWDS source at a ref.
- **Hand-authored:** one JSON spec per component, covering anatomy, element types, ARIA, roles,
  idref pairs, and parent/child relationships. A JSON Schema validates each spec, and each spec
  cites the Twig template it was derived from.
- **Committed per ref:** generated data lives under `src/validator/data/<ref>/`. The CLI then
  works without a USWDS clone, and a result can be reproduced from the repo alone. At v3.14.0
  the golden renders total 1.3 MB.

### Rendering golden markup

- **Engine:** use `twig` (twig.js), pinned to exactly `3.0.0`, the same library and version
  USWDS uses. Map namespaces the way Storybook does (`.storybook/main.js`): `@components` →
  `packages/`, `@templates` → `packages/templates/`. In twig.js the namespace keys are written
  without the `@` (`{ components, templates }`).
- **Template reading: materialize the tree.** The generator runs
  `git archive <ref> packages | tar -x` into a temp directory and uses twig's stock filesystem
  loader.
  - Rejected: a custom twig loader backed by `git show` (`src/lib/git-source.ts`). Speed doesn't
    decide this, since both approaches are fast. Correctness does. Templates use relative
    includes (`{% extends "../usa-table.twig" %}`, `{% import "./_primary-menu-macro.twig" %}`),
    and the filesystem loader resolves them exactly as USWDS's own build does. A git-backed
    loader would have to reimplement path resolution and namespace expansion.
  - The generator is a dev-time npm script, not runtime code, so the temp directory costs
    nothing at runtime.
- **Pairing data with templates:**
  - Template `<name>.twig` pairs with `<name>.json`, `<name>~<variant>.json`, and
    `<name>--<variant>.json`. The JSON is looked up in the template's own directory or its
    `content/` subdirectory.
  - Each variant is deep-merged over its root JSON with `lodash.merge`, as
    `webpack.twig.config.js` does. Pin `lodash.merge` to exactly `4.6.2` (54 KB).
  - A template with no data renders with `{}`.
  - Files starting with `_` are partials. They aren't rendered on their own, only through the
    templates that include them.
- **Unpaired data files:** 7 data files don't follow the naming convention. Storybook imports
  them by hand (for example `usa-input-mask-phone.json` and
  `usa-header--extended-megamenu.json`). The generator keeps a small explicit map that pairs or
  ignores each one. A test fails when a data file is neither paired nor ignored, so new upstream
  variants get noticed instead of silently dropped.
- **Undefined variables stay non-strict.** USWDS templates rely on undefined variables
  rendering as empty, for optional flags such as `disabled_state`, `icon_name`, and `expanded`.
  With `strict_variables: true`, 114 of 187 renders fail, so it can't be used to detect data
  gaps. Data gaps show up instead as built-in rule hits (`valid-id` on `id=""`, `text-content`,
  `empty-heading`) and are triaged in #38.

### Golden suite policy

The epic requires zero errors on USWDS's own reference renders. The spike shows that the renders
contain real upstream defects as well as documentation demo pages. #38 therefore commits two
things per ref:

- **An exclusion list of demo pages.** These are documentation showcases, not components:
  `usa-icon` (an icon browser with `onclick`, 243 duplicated classes, and 486 inline styles),
  `usa-icon--sizes`, and `usa-fonts`. #38 reviews the other typography and utility showcases
  (`usa-type-*`, `usa-prose`) before adding them, since none of them tripped a rule here.
- **A known-issues list** of `{ file, ruleId, line, reason }` entries for genuine upstream
  defects. Each entry needs a reason. Examples: `aria-label` on the role-less
  `.usa-embed-container` `<div>`, two `<nav aria-label="Secondary navigation">` in `usa-docs`,
  and the duplicate `usa-button--unstyled` class.

Only the listed messages are excused. The suite then requires zero errors, so a new upstream
regression still fails the test.

### Inputs: HTML and Lit

- **Lit uses an html-validate transformer.** The plugin's `transformer` yields one `Source` per
  `` html`...` `` template, with `offset`, `line`, `column`, and `originalData` set. Each
  `${expr}` is replaced with a placeholder of the same length, so offsets inside the chunk stay
  correct without a source map. A `processAttribute` hook turns placeholder attribute values
  into `DynamicValue`, which html-validate rules already skip.
  - Rejected: preprocessing outside html-validate and calling `validateSource` per chunk. The
    spike shows it maps positions identically. The transformer is chosen because it uses
    html-validate's own extension point, so a published plugin also works with the stock
    `html-validate` CLI and editor integrations.
- **#54 replaces the template scanner.** The spike finds `html` templates with a regex. #54 needs
  a real JS/TS tokenizer that handles nested templates, comments, and backticks inside strings,
  and it must choose that tokenizer and justify the dependency. The Lit frontend also has to
  tune `attr-quotes`, because `attr=${x}` is idiomatic Lit.
- **JSX and Svelte are deferred.** When JSX comes back, capitalized wrapper components (such as
  `@trussworks/react-uswds`) are skipped with an `info` message.

### Contracts: JSON Schema, defined once in zod

The component-spec format and the report format are defined in zod and emitted as JSON Schema
under `schemas/`. JSON Schema is used for these contracts only, not for checking markup.

### Scope: uswds-elements is not a source of truth

The existing uswds-elements web components are not a source of truth. `<usa-*>` and other custom
elements are skipped with an `info` message from `uswds/unverified-component`.

## Rejected alternatives

| Alternative                          | Why not                                                                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| axe-core                             | Needs a DOM and checks rendered accessibility, not conformance to USWDS markup. It can't say "this should be `usa-alert__heading`". |
| Hand-rolled rules on parse5          | Would reimplement the HTML content model, ARIA tables, and position tracking that html-validate already ships and maintains.        |
| Tree-diffing against golden renders  | Too brittle when content varies. Every heading level, item count, or extra utility class would show up as a diff.                   |
| JSON Schema as the markup validator  | Can't express relationships between nodes (parent/child, idref targets) or report source positions.                                 |
| Twig loader backed by `git show`     | Would have to reimplement relative-path and namespace resolution. See [Rendering golden markup](#rendering-golden-markup).          |
| `strict_variables` to find data gaps | USWDS templates depend on undefined variables rendering as empty. In strict mode, 114 of 187 renders fail.                          |

## Consequences

- **Golden renders are pre-JS source markup.** For example, USWDS JS adds `role="dialog"` to
  the modal wrapper at runtime (`packages/usa-modal/src/index.js:246`), so the template's
  `<div aria-labelledby>` trips `aria-label-misuse`. Specs and rules have to describe the markup
  an author writes, not the DOM after JS runs. The same split drives
  `uswds/js-generated-markup` (#48).
- **Parent checks must be done by our own rules.** html-validate doesn't enforce
  `element-permitted-parent` at a fragment's root: a bare `<li>x</li>` passes. Agent output is
  usually a fragment, so `uswds/bem-structure` and `uswds/component-structure` must handle "must
  be inside X" themselves.
- **Ids in `<template>` are scoped.** html-validate parses `<template>` content, including
  `<template shadowrootmode="open">`, and runs rules on it. `no-dup-id` treats each template as
  its own id scope, so the same id inside and outside a template isn't reported. That is the
  behavior shadow roots need in the follow-on web components epic. Content-model rules
  (`no-implicit-close`, `close-order`) still apply inside a template.
- **Adding a ref costs ~1.3 MB** of committed golden renders, plus the other generated data.
- **Dev dependencies are added in #38:** `twig@3.0.0` (2.2 MB) and `lodash.merge@4.6.2`. They're
  needed only to generate data, not at runtime.
- **No plan changes are needed.** Render pass rate is 100% (target ≥95%) and Lit position
  mapping works, so epic #32 stands as written.

## Spike measurements

These were run on throwaway branch `spike/validator` (not merged) against USWDS `v3.14.0`, on
Node 24.13.0 under WSL2.

### Render feasibility

| Measure                                                 | Value                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| Non-test `.twig` templates                              | 118                                                             |
| Partials (`_*.twig`, rendered through includes)         | 18                                                              |
| Entry templates rendered                                | 100, across 60 packages                                         |
| Content data JSON files                                 | 144                                                             |
| Data files paired by naming convention                  | 137                                                             |
| Data files needing an explicit mapping                  | 7                                                               |
| Renders (template × variant)                            | 187                                                             |
| **Renders without error**                               | **187 / 187 (100%)**                                            |
| Render time, all 187                                    | 158 ms (0.38 s wall time including Node startup)                |
| Materializing the tree (`git archive v3.14.0 packages`) | 0.14 s, 14 MB, 1,413 files                                      |
| Reading the 287 files with `git show`, for comparison   | 0.48 s one process per file; 0.03 s with `git cat-file --batch` |
| Golden output size                                      | 1.3 MB; median render 1.3 KB, largest 271 KB (`usa-icon`)       |

The 7 data files needing an explicit mapping are:

- `usa-alert/src/content/test-usa-alert-content.json`
- `usa-header/src/usa-header--extended/usa-header--extended-megamenu.json`
- `usa-input-mask/src/content/usa-input-mask-{alphanumeric,phone,ssn,zip}.json`
- `usa-nav/src/usa-nav.json`

There were no render failures, but "renders without error" isn't the same as "renders
correctly." A first pass of the spike missed data for the `packages/templates/` pages, because
their JSON doesn't sit under a `src/` directory. Those pages rendered without errors but with
empty banners. #38 should keep a test that every rendered variant actually used a data file
when one exists.

### html-validate fit (11.16.1)

| Check                                        | Result                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plugin with a custom rule, loaded in-process | Works. `uswds/class-known` reported `2:43` on the exact class token, using `event.valueLocation`.                                                     |
| Determinism                                  | Two separate `HtmlValidate` instances gave byte-identical `JSON.stringify(report)`. Messages are sorted by offset.                                    |
| Lit position mapping (transformer)           | Works. Messages land on the right line and column in the `.ts` file, for example `uswds/class-known 4:16` on `usa-alert__header`.                     |
| `${expr}` in attributes                      | Same-length placeholder plus `DynamicValue`. No false positives from dynamic `class`, `href`, or `aria-controls`. `attr-quotes` fires on `attr=${x}`. |
| `<template>` / `<template shadowrootmode>`   | Content is parsed and checked. `no-dup-id` is scoped per template.                                                                                    |
| Fragment root                                | `element-permitted-parent` isn't checked: `<li>x</li>` passes.                                                                                        |
| Speed over all 187 renders                   | 1.43 s total, including ~100 ms config warm-up. Median 5.6 ms per render.                                                                             |

### Built-in rules on USWDS's own markup

`html-validate:recommended` was run over all 187 renders rather than the planned sample of about 10. That means every built-in rule that fires on USWDS markup is known now instead of turning up
later in #38.

- **Off:** the rule checks style or whole documents, not USWDS conformance.
- **Tune:** keep the rule but change its options.
- **Known issue:** the markup is an upstream defect or a data gap. It's recorded per file under
  [Golden suite policy](#golden-suite-policy) and the rule stays on.
- **Exclude:** the hit comes only from demo pages, which are excluded from the golden suite.

| Rule                                                        | Msgs | Files | Cause                                                                                                                                                                                                                                | Decision                                                                                      |
| ----------------------------------------------------------- | ---: | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `no-trailing-whitespace`                                    |  691 |    57 | Formatting                                                                                                                                                                                                                           | Off                                                                                           |
| `void-style`                                                |  103 |    25 | USWDS writes `<input/>`. Style only                                                                                                                                                                                                  | Off                                                                                           |
| `no-redundant-role`                                         |   55 |    24 | `role="img"` on SVG `<img>` is deliberate (uswds-site `_components/identifier/guidance/accessibility.md`); `role="columnheader"` on `<th>` in `usa-table--sortable` (27); `role="button"` on `<button>` in the language selector (4) | Tune (`exclude: ["img"]`); the other roles are known issues (upstream) and stay on for agents |
| `tel-non-breaking`                                          |   26 |    13 | Phone numbers with ordinary spaces in footers and pages                                                                                                                                                                              | Off (typography, not conformance)                                                             |
| `wcag/h32`                                                  |   13 |    10 | Component demos wrap fields in `<form>` without a submit button                                                                                                                                                                      | Off (fragments are rarely whole forms)                                                        |
| `prefer-button`                                             |    8 |     8 | `<input type="submit">` is valid USWDS (`usa-button`)                                                                                                                                                                                | Off                                                                                           |
| `aria-label-misuse`                                         |   12 |     8 | Modal `<div aria-labelledby>` gets `role="dialog"` from JS; `aria-label` on embed container; `aria-label` on the pagination overflow `<li>` (8 msgs, 4 files)                                                                        | Tune (modal is pre-JS); embed and pagination are known issues (upstream)                      |
| `attribute-allowed-values`                                  |   13 |     7 | `id=""` when an optional id isn't in the data                                                                                                                                                                                        | Known issue (data gap)                                                                        |
| `autocomplete-password`                                     |    9 |     6 | USWDS password fields omit `autocomplete`                                                                                                                                                                                            | Known issue (upstream); stays on for agents                                                   |
| `input-attributes`                                          |    5 |     5 | `autocapitalize` on `type="email"` in page templates                                                                                                                                                                                 | Known issue (upstream)                                                                        |
| `no-implicit-input-type`                                    |   13 |     4 | `<input>` without `type` (defaults to text)                                                                                                                                                                                          | Off                                                                                           |
| `element-permitted-content`                                 |   11 |     4 | RDFa `<meta property>` in breadcrumb `<li>`; `<legend>` directly under `<form>` in `usa-password-reset-form`; `<tt>` in `<h4>` (`usa-fonts` demo); `<th>` directly under `<thead>` (`usa-icon--sizes` demo)                          | Known issue (built-in false positive for RDFa; legend is upstream); exclude (demos)           |
| `no-implicit-close`                                         |    8 |     4 | Placeholder copy `<Here’s space for…>` (see `close-order`) leaves `<p>` and `<body>` unclosed                                                                                                                                        | Known issue (same cause as `close-order`)                                                     |
| `close-order`                                               |   52 |     4 | Placeholder copy `<Here’s space for…>` is rendered raw and parsed as an element                                                                                                                                                      | Known issue (upstream placeholder text)                                                       |
| `element-name`, `element-case`, `attr-case`, `attr-spacing` |   24 |     4 | Same placeholder copy                                                                                                                                                                                                                | Known issue (same cause)                                                                      |
| `no-inline-style`                                           |  488 |     3 | 486 in the `usa-icon` demo; 2 in button demos with a dark wrapper                                                                                                                                                                    | Exclude (demos); Off                                                                          |
| `no-dup-class`                                              |  245 |     3 | 243 in the `usa-icon` demo; `usa-button--unstyled` twice; `usa-legend` twice                                                                                                                                                         | Exclude (demo); known issue (the other two)                                                   |
| `prefer-native-element`                                     |  245 |     2 | 244 in the `usa-icon` demo; `role="region"` on `.usa-summary-box`, which the template sets on purpose                                                                                                                                | Exclude (demo); tune (allow `region`)                                                         |
| `valid-id`                                                  |    3 |     3 | `id=""`, as above                                                                                                                                                                                                                    | Known issue (data gap)                                                                        |
| `form-dup-name`                                             |    4 |     2 | Checkbox groups share a `name`                                                                                                                                                                                                       | Tune (add `checkbox` to `shared`)                                                             |
| `unique-landmark`                                           |    3 |     2 | Two `<nav aria-label="Secondary navigation">` in `usa-docs`; role-less `region` in the icon demo                                                                                                                                     | Known issue (upstream); exclude (demo)                                                        |
| `wcag/h63`                                                  |   11 |     1 | `usa-icon--sizes` demo table                                                                                                                                                                                                         | Exclude (demo)                                                                                |
| `deprecated`                                                |    2 |     1 | `<tt>` in the `usa-fonts` demo                                                                                                                                                                                                       | Exclude (demo)                                                                                |
| `no-deprecated-attr`                                        |    1 |     1 | `frameborder` on the embed-container `<iframe>`                                                                                                                                                                                      | Known issue (upstream)                                                                        |
| `no-dup-attr`                                               |    1 |     1 | `class` twice in the `usa-icon` demo                                                                                                                                                                                                 | Exclude (demo)                                                                                |
| `wcag/h30`                                                  |    1 |     1 | Empty `<a class="usa-button">` in the `usa-button--links` data                                                                                                                                                                       | Known issue (data gap)                                                                        |
| `text-content`                                              |    1 |     1 | `usa-nav__close` image has `alt=""` in the `usa-header--extended` data                                                                                                                                                               | Known issue (data gap)                                                                        |
| `empty-heading`                                             |    1 |     1 | Spanish `usa-sign-in--multiple` variant is missing a heading string                                                                                                                                                                  | Known issue (data gap)                                                                        |
| `no-implicit-button-type`                                   |    1 |     1 | `<button>` without `type` in `usa-language-selector--header`                                                                                                                                                                         | Known issue (upstream); stays on for agents                                                   |

Rules marked "stays on for agents" catch real mistakes in agent output, so they stay on even
though USWDS's own markup trips them. #38 confirms each "known issue" line against the template
before recording it.
