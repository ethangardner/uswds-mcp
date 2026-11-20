import { describe, it, expect } from "vitest";
import { COMPONENT_RELATED_TEMPLATES, PATTERN_RELATED_TEMPLATES } from "./related-templates.js";
import { findTemplate } from "./template-lookup.js";
import { buildTemplate } from "../tools/test-support/fixture-store.js";

// The slugs of USWDS's form templates on the site at v3.14.0 (uswds-site/_templates/form-templates).
const FORM_TEMPLATES = new Map(
  ["name-form", "address-form"].map((slug) => [slug, buildTemplate(slug)]),
);

describe.each([
  ["component", COMPONENT_RELATED_TEMPLATES],
  ["pattern", PATTERN_RELATED_TEMPLATES],
])("%s related templates", (_, table) => {
  it.each(Object.entries(table))(
    "%s names templates get_template_markup can render",
    (_, entries) => {
      for (const entry of entries) {
        expect(findTemplate(FORM_TEMPLATES, entry.template), entry.template).toBeDefined();
      }
    },
  );
});
