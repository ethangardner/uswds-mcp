// Hand-maintained annotations for settings with confirmed non-obvious behavior
// that isn't captured anywhere in uswds-site's own settings YAML (no cascade/
// dependency field exists there to source this from). Follows the same pattern
// as CLASSIFICATION_NOTES in get-icon-recolorability.ts and RELATED_TEMPLATES in
// get-component.ts: a small local Record merged into a tool's response, keyed by
// the exact `var` name from the underlying settings data.
//
// First entry, confirmed via direct testing: $theme-color-*-family settings do
// NOT cascade to the individual grade variables (-lighter/-light/-dark/-darker/
// -darkest) for that role. Every grade has its own independent hardcoded
// default, entirely unrelated to -family. Verified two ways: (1) grepped the
// entire installed uswds-core source — $theme-color-primary-family is never
// referenced anywhere outside its own declaration; (2) live: setting only
// $theme-color-primary-family (and $theme-color-primary itself) to a custom red
// left .usa-button's :hover state (driven by $theme-color-primary-dark)
// rendering the ORIGINAL DEFAULT navy blue — a real, silent, easy-to-ship bug.

const FAMILY_CASCADE_NOTE =
  "This setting does NOT cascade to the individual grade variables for this role " +
  "(-lighter/-light/-dark/-darker/-darkest, etc.) — each has its own independent " +
  "hardcoded default, unrelated to this setting. Confirmed by reading source: this " +
  "-family variable is never referenced anywhere outside its own declaration. If a " +
  "customization needs to reach a grade beyond the base color (e.g. a button's " +
  ":hover/:active state, which reads a -dark/-darker grade), that grade must be set " +
  "explicitly — setting only -family will silently leave it at the ORIGINAL default " +
  "palette (e.g. blue), which can produce a jarring mismatched color in a state that's " +
  "easy to forget to check. To hit an exact color a system-palette token doesn't match, " +
  "every individual grade setting also accepts a literal hex color in place of a token " +
  'string (e.g. #c8102e instead of "red-50") with no compile-warning penalty — this is ' +
  "the reliable way to set a precise brand color per grade.";

const STATE_FAMILY_NOTE =
  FAMILY_CASCADE_NOTE +
  " This role is also entirely separate from $theme-color-primary/-secondary: a component " +
  "using a semantic-state variant (e.g. usa-site-alert--info, usa-site-alert--emergency) reads " +
  "color from ITS OWN family setting, not from primary/secondary at all. Overriding primary or " +
  "secondary has zero effect on these variants.";

const FAMILY_SETTINGS_NOTES: Record<string, string[]> = {
  "$theme-color-base-family": [FAMILY_CASCADE_NOTE],
  "$theme-color-primary-family": [FAMILY_CASCADE_NOTE],
  "$theme-color-secondary-family": [FAMILY_CASCADE_NOTE],
  "$theme-color-accent-warm-family": [FAMILY_CASCADE_NOTE],
  "$theme-color-accent-cool-family": [FAMILY_CASCADE_NOTE],
  "$theme-color-error-family": [STATE_FAMILY_NOTE],
  "$theme-color-warning-family": [STATE_FAMILY_NOTE],
  "$theme-color-success-family": [STATE_FAMILY_NOTE],
  "$theme-color-info-family": [STATE_FAMILY_NOTE],
  "$theme-color-disabled-family": [STATE_FAMILY_NOTE],
};

/** Notes for a given setting `var` name, if any are known. */
export function getSettingNotes(varName: string | undefined): string[] | undefined {
  if (!varName) return undefined;
  return FAMILY_SETTINGS_NOTES[varName];
}
