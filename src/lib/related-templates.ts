/**
 * A USWDS template that shows how to compose several instances of a component or pattern.
 * Component and pattern docs don't cover spacing between, for example, several fieldsets in
 * one form; USWDS's form templates show it.
 */
export interface RelatedTemplate {
  /** A template slug for get_template_markup. */
  template: string;
  note: string;
}

const NAME_FORM: RelatedTemplate = {
  template: "name-form",
  note: "USWDS's own composition example — shows spacing conventions when combining multiple form sections. Render it with get_template_markup.",
};

const ADDRESS_FORM: RelatedTemplate = {
  template: "address-form",
  note: "USWDS's own composition example for an address form with multiple fieldsets. Render it with get_template_markup.",
};

/** Related templates that get_component returns, keyed by component slug. */
export const COMPONENT_RELATED_TEMPLATES: Record<string, RelatedTemplate[]> = {
  form: [NAME_FORM, ADDRESS_FORM],
};

/** Related templates that get_pattern returns, keyed by pattern slug. */
export const PATTERN_RELATED_TEMPLATES: Record<string, RelatedTemplate[]> = {
  "patterns-create-a-user-profile-name": [NAME_FORM],
  "patterns-create-a-user-profile-address": [ADDRESS_FORM],
};
