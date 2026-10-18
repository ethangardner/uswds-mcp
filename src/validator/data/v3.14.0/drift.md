# USWDS reference drift: v3.13.0 → v3.14.0

## Specs to review

- **_usa-password**: `packages/uswds-core/src/js/utils/toggle-form-input.js` changed
- **usa-accordion**: `packages/usa-accordion/src/index.js` changed; renders added, removed, or changed: `usa-accordion/usa-accordion~icon-end`, `usa-accordion/usa-accordion~icon-start`
- **usa-breadcrumb**: renders added, removed, or changed: `usa-breadcrumb/usa-breadcrumb--truncate`, `usa-breadcrumb/usa-breadcrumb--wrap`
- **usa-character-count**: `packages/usa-character-count/src/index.js` changed
- **usa-combo-box**: `packages/usa-combo-box/src/index.js` changed
- **usa-date-picker**: `packages/usa-date-picker/src/index.js` changed
- **usa-fieldset**: `packages/usa-memorable-date/src/usa-memorable-date.twig` changed
- **usa-file-input**: `packages/usa-file-input/src/index.js` changed
- **usa-footer**: `packages/usa-footer/src/index.js` changed
- **usa-form-group**: `packages/usa-memorable-date/src/usa-memorable-date.twig` changed
- **usa-hint**: `packages/usa-memorable-date/src/usa-memorable-date.twig`, `packages/usa-range/src/usa-range.twig` changed
- **usa-in-page-navigation**: `packages/usa-in-page-navigation/src/index.js` changed
- **usa-language-selector**: `packages/usa-language-selector/src/index.js` changed
- **usa-legend**: `packages/usa-memorable-date/src/usa-memorable-date.twig` changed
- **usa-memorable-date**: `packages/usa-memorable-date/src/usa-memorable-date.twig` changed; renders added, removed, or changed: `usa-memorable-date/usa-memorable-date`
- **usa-modal**: `packages/usa-modal/src/index.js` changed
- **usa-nav**: `packages/usa-header/src/index.js` changed
- **usa-range**: `packages/usa-range/src/usa-range.twig` changed; renders added, removed, or changed: `usa-range/usa-range`
- **usa-skipnav**: `packages/usa-skipnav/src/index.js` changed
- **usa-table**: `packages/usa-table/src/index.js` changed
- **usa-time-picker**: `packages/usa-time-picker/src/index.js` changed
- **usa-tooltip**: `packages/usa-tooltip/src/index.js` changed

No review needed: usa-alert, usa-banner, usa-button, usa-button-group, usa-card, usa-checkbox, usa-collection, usa-date-range-picker, usa-error-message, usa-form, usa-graphic-list, usa-header, usa-hero, usa-icon, usa-icon-list, usa-identifier, usa-input, usa-input-mask, usa-input-prefix-suffix, usa-label, usa-link, usa-list, usa-media-block, usa-pagination, usa-process-list, usa-radio, usa-search, usa-section, usa-select, usa-sidenav, usa-site-alert, usa-site-title, usa-step-indicator, usa-summary-box, usa-tag, usa-textarea, usa-validation.

## Suites against the new ref

Golden suite: 188 passed, 0 failed.

Spec mutations: 1331/1331 detected.

## Candidates changed

Generated candidate specs changed for `usa-range`. Run `npm run specs:diff <package>` to compare them with the committed specs.

## Golden renders

Added:
- `usa-accordion/usa-accordion~icon-end`
- `usa-accordion/usa-accordion~icon-start`
- `usa-breadcrumb/usa-breadcrumb--truncate`

Removed:
- `usa-breadcrumb/usa-breadcrumb--wrap`

Changed:
- `usa-memorable-date/usa-memorable-date`
- `usa-range/usa-range`

## Classes

Added:
- usa-accordion: `usa-accordion--icon-end`, `usa-accordion--icon-start`
- usa-breadcrumb: `usa-breadcrumb--truncate`

Removed:
- usa-breadcrumb: `usa-breadcrumb--wrap`

## JS-generated classes

Added:
None.

Removed:
None.
