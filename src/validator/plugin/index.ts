import type { Plugin, RuleConfig } from "html-validate";
import { ClassKnown } from "./rules/class-known.js";
import { BemStructure } from "./rules/bem-structure.js";
import { ComponentStructure } from "./rules/component-structure.js";
import { Idref } from "./rules/idref.js";
import { AriaContract } from "./rules/aria-contract.js";
import { RoleContract } from "./rules/role-contract.js";
import { UnverifiedComponent } from "./rules/unverified-component.js";

/**
 * Built-in rules that are off in `uswds:recommended`, because they check style or whole
 * documents rather than USWDS conformance. Each was measured against all 187 v3.14.0 golden
 * renders; see "Built-in rules on USWDS's own markup" in docs/adr/0001-markup-validator.md.
 */
const BUILT_INS_OFF = [
  "no-trailing-whitespace",
  "void-style", // USWDS writes `<input/>`
  "tel-non-breaking",
  "wcag/h32", // demos and agent fragments wrap fields in <form> without a submit button
  "prefer-button", // `<input type="submit" class="usa-button">` is valid USWDS
  "no-implicit-input-type",
  "no-inline-style",
  // These three fired only on markup USWDS's own templates write, with no true positive in the
  // golden suite or the eval set (#58, #101).
  "aria-label-misuse", // ARIA that assistive technology ignores; not a defect
  "input-attributes", // autocapitalize on email/password fields
  "doctype-style", // lowercase doctype
];

const recommendedRules: RuleConfig = {
  ...Object.fromEntries(BUILT_INS_OFF.map((rule) => [rule, "off"])),
  // Not in html-validate:recommended; an unlabeled field is a common agent defect.
  "input-missing-label": "error",
  // USWDS deliberately puts role="img" on SVG <img> (identifier accessibility guidance), and
  // role="columnheader"/"rowheader" on the sortable table's <th>.
  "no-redundant-role": ["error", { exclude: ["img", "columnheader", "rowheader"] }],
  // `.usa-summary-box` sets role="region" on purpose.
  "prefer-native-element": ["error", { exclude: ["region"] }],
  // Checkbox groups share a name.
  "form-dup-name": ["error", { shared: ["radio", "checkbox", "button", "reset", "submit"] }],
  "uswds/class-known": "error",
  "uswds/bem-structure": "error",
  "uswds/component-structure": "error",
  "uswds/idref": "error",
  "uswds/aria-contract": "error",
  "uswds/role-contract": "error",
  "uswds/unverified-component": "warn",
};

/**
 * The `uswds` html-validate plugin. `uswds:recommended` tunes html-validate's built-ins for
 * USWDS markup and enables the `uswds/*` rules. Extend it after
 * `html-validate:recommended`: html-validate doesn't resolve `extends` inside a plugin preset.
 */
export const uswdsPlugin: Plugin = {
  name: "uswds",
  rules: {
    "uswds/class-known": ClassKnown,
    "uswds/bem-structure": BemStructure,
    "uswds/component-structure": ComponentStructure,
    "uswds/idref": Idref,
    "uswds/aria-contract": AriaContract,
    "uswds/role-contract": RoleContract,
    "uswds/unverified-component": UnverifiedComponent,
  },
  configs: {
    recommended: { rules: recommendedRules },
  },
};
