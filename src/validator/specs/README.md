# Component specs

One JSON file per USWDS component, describing its **anatomy**: the parts an author writes, which
element each part is, its required attributes, ARIA, ids, and where it sits. Validator rules
enforce specs, and the follow-on web components conversion reads them as anatomy, so specs stay
framework-neutral and assume nothing about light DOM.

Specs are validated against [`schemas/component-spec.schema.json`](../../../schemas/component-spec.schema.json)
(emitted from `schema.ts` by `npm run schemas`) every time they load. An invalid spec throws
`<file>: <field path>: <problem>` before any rule runs.

## Format

```json
{
  "$schema": "../../../schemas/component-spec.schema.json",
  "component": "accordion",
  "package": "usa-accordion",
  "docs": "/components/accordion/",
  "sources": ["packages/usa-accordion/src/usa-accordion.twig", "..."],
  "parts": {
    "root": { "class": "usa-accordion", "element": ["div"], "requiredChildren": ["button"] },
    "button": {
      "class": "usa-accordion__button",
      "element": ["button"],
      "attributes": { "type": { "required": true, "values": ["button"], "reason": "..." } },
      "aria": { "aria-controls": { "required": true, "idref": "content" } },
      "parent": { "part": "heading", "direct": true }
    }
  }
}
```

| Field                   | Meaning                                                                                | Enforced by                      |
| ----------------------- | -------------------------------------------------------------------------------------- | -------------------------------- |
| `component`, `docs`     | uswds-site slug and docs path; messages link `https://designsystem.digital.gov<docs>`  | all                              |
| `sources`               | Templates and guidance the spec was derived from; the first is each message's `source` | —                                |
| `parts.<name>.class`    | The class that identifies the part                                                     | `uswds/component-structure`      |
| `element`               | Allowed tags; the first one is used in `expected` snippets                             | `uswds/component-structure`      |
| `attributes`            | `required`, allowed `values`, `forbidden`, a `reason` shown in messages                | `uswds/component-structure`      |
| `id`                    | `"required"` when other parts reference it                                             | `uswds/component-structure`      |
| `parent`                | `{ part, direct }`: a direct child of, or anywhere inside, another part                | `uswds/component-structure`      |
| `requiredChildren`      | Parts that must appear inside this one                                                 | `uswds/component-structure`      |
| `composedBy`            | Classes of other components that reuse this part in their own structure (see below)    | `uswds/component-structure`      |
| `aria`                  | Same shape as `attributes`, for `aria-*`                                               | `uswds/aria-contract` (#46)      |
| `role`                  | `{ required, forbidden }`                                                              | `uswds/role-contract` (#46)      |
| `attributes/aria.idref` | The value must be the id of an element that is the named part                          | `uswds/idref` (#45)              |
| `landmark`              | `{ element, accessibleName }`                                                          | `uswds/landmark-semantics` (#47) |

In a fragment, a root-level part whose `parent` is missing is a warning, since the parent may be
outside the snippet.

### `composedBy`

USWDS reuses parts across components: the banner's toggle is
`usa-accordion__button usa-banner__button` inside a `<header>`, not an accordion heading, and the
header nav is `ul.usa-nav__primary.usa-accordion`. List the other component's class in
`composedBy`, and the element is checked against that component's spec instead. Find these by
grepping the golden renders for the part's class.

### A part matches its class everywhere

Rules find parts by class across the whole document, not only inside the component's root. Only
list a class as a part if the constraints hold wherever that class appears. For example, the
input group spec can't claim `usa-input` as a part with an `usa-input-group` parent, because most
`usa-input`s have no group.

### Across USWDS versions

Specs are shared by every committed ref, and the golden suite runs each ref's renders against
them. Version-specific vocabulary (a modifier added in 3.14.0) lives in each ref's generated
data, not in specs. If a spec claim ever differs between refs, add `since`/`until` fields to the
schema for that claim rather than forking the spec file. At v3.13.0 and v3.14.0 no spec field
differs: both golden suites pass with the same specs.

## Authoring a spec

1. **Read the template**: `packages/usa-<name>/src/*.twig` at the validator's ref (via the
   `get_component_source` MCP tool or `git show <ref>:<path>` in a uswds clone), and its content
   JSON variants. Only describe markup an author writes: markup that USWDS JavaScript generates
   (`packages/usa-<name>/src/index.js`) belongs to `uswds/js-generated-markup` (#48).
2. **Read the guidance**: uswds-site `_components/<slug>/guidance/accessibility.md` and
   `_data/accessibility-tests/<slug>.yml`. Every ARIA or semantics claim needs one of these, or
   the template, in `sources`.
3. **Check every golden render** of the package and any other golden that reuses its classes
   (`grep -rl <class> src/validator/data/<ref>/golden`). Differences become alternatives in
   `element` / `values`, or `composedBy`.
4. **Run `npm test`.** The component-structure suite runs every golden render of the spec's
   package (zero errors) and derives mutations from the spec: swapping each part's element,
   unwrapping each part's parent, and removing each required attribute. Each must fire on its line.
