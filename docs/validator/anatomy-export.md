# USWDS anatomy export

A stable, versioned bundle per USWDS component, for tools that build on USWDS markup without
importing validator internals. The first consumer is the follow-on epic that converts USWDS HTML
into shadow-DOM web components.

## Getting bundles

```sh
npm run export:anatomy                 # newest committed USWDS version
npm run export:anatomy -- --ref v3.13.0
```

This writes `exports/<ref>/<package>.json` for every component, plus `exports/<ref>/index.json`.
Or call the API from this repository (`src/validator/index.ts`):

```ts
import { getAnatomy, anatomyIndex } from "./src/validator/index.js";

const accordion = getAnatomy("usa-accordion"); // or "accordion"; optional second arg: ref
```

Bundles are **generated, not committed.** They're deterministic from the committed reference
data, so committing them would duplicate about 2 MB of golden renders per USWDS version that could
drift. `npm test` builds and schema-validates every bundle on each CI run. `getAnatomy` reads
golden renders from the source tree, so it needs a checkout of this repository (`dist/` doesn't
ship them).

Bundles are keyed by **package**, not component slug, because several packages share a docs slug
(`usa-header`, `usa-nav`, `usa-skipnav`, and `usa-site-title` are all documented under "header").

## Fields

The contract is [`schemas/anatomy-bundle.schema.json`](../../schemas/anatomy-bundle.schema.json).

| Field                  | Contents                                                                                                                                                                 | Guarantee                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `schemaVersion`        | Bundle format version (semver)                                                                                                                                           | See versioning below                                                             |
| `uswdsVersion`         | The USWDS ref the bundle describes, e.g. `v3.14.0`                                                                                                                       | Data is reproducible from the repo at this ref                                   |
| `component`, `package` | uswds-site slug and USWDS package                                                                                                                                        | `package` is unique                                                              |
| `docsUrl`              | The component's guidance                                                                                                                                                 |                                                                                  |
| `spec`                 | The hand-authored [component spec](../../src/validator/specs/README.md): parts, elements, attributes, ARIA, roles, ids, parents, required children, landmarks; or `null` | Reviewed by a person and cites its sources; every golden variant passes it       |
| `variants`             | Golden renders: `{ id, variant, contentFile, template, kind, html }` per Twig template × content variant                                                                 | `html` is USWDS's own source markup, rendered with USWDS's twig version and data |
| `classes`              | The package block's `elements`, `modifiers`, and `elementModifiers`                                                                                                      | Every class exists at `uswdsVersion`                                             |
| `jsGenerated`          | Classes USWDS JavaScript adds at runtime                                                                                                                                 | Never present in source markup                                                   |
| `sources`              | Every uswds and uswds-site file the bundle was derived from                                                                                                              | Paths are relative to each repo's root                                           |

## Versioning

`schemaVersion` follows semver for the bundle **format**, independent of `uswdsVersion`:

- **Major:** a field is removed, renamed, or changes type or meaning.
- **Minor:** a field is added. Consumers should ignore fields they don't know.
- **Patch:** documentation or description changes only.

A change to USWDS content (a new variant, a spec fix) changes the data, not `schemaVersion`.

## Limits that matter for shadow DOM

- **Ids assume one document scope.** Specs' `idref` claims (an accordion button's `aria-controls`
  names its content's id) assume the referencing and referenced elements share a scope. Inside a
  shadow root, ids don't cross the boundary. The validator resolves ids through an `IdScope`
  seam (`src/validator/plugin/id-scope.ts`, from #45) with one `DocumentScope`; a
  `ShadowRootScope` belongs to the web components epic.
- **Variants are pre-JavaScript source markup.** What USWDS JavaScript builds at runtime is listed
  in `jsGenerated`, not shown in `html`. For example, the modal's wrapper and `role="dialog"`.
- **`spec` is `null`** for packages that have golden renders but no reviewed spec yet (mostly
  documentation showcases and utility demos). See `index.json`.
- **Lifecycle status** isn't in the bundle; it comes from uswds-site, which isn't versioned by
  USWDS ref.
