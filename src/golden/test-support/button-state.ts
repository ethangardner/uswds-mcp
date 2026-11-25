/**
 * Independent oracle for the Storybook button-state demos that `renderCase` must strip: an
 * element whose class carries `usa-button--hover|active|focus`, or `usa-focus` alongside
 * `usa-button`. Deliberately not the runtime pattern, so a mistake in that one can't hide here.
 */
export const BUTTON_STATE_DEMO =
  /\busa-button--(?:hover|active|focus)\b|<\w+\b[^>]*\bclass="[^"]*\busa-button\b[^"]*\busa-focus\b/;
