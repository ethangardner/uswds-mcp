import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { repeat } from "lit/directives/repeat.js";
// USWDS enhances `.usa-combo-box` in place (it adds the text input, list and toggle).
import comboBox from "@uswds/uswds/js/usa-combo-box";

let nextId = 0;

@customElement("agency-picker")
export class AgencyPicker extends LitElement {
  @property({ type: Array }) agencies: string[] = [];
  @property() label = "Agency";
  @property() value = "";

  private readonly inputId = `agency-picker-${nextId++}`;

  // Light DOM so the global USWDS CSS and JS apply.
  protected createRenderRoot() {
    return this;
  }

  render() {
    // USWDS rewrites the DOM inside .usa-combo-box, so re-create it from scratch
    // whenever the option list changes instead of letting Lit patch it.
    return html`
      <label class="usa-label" for=${this.inputId}>${this.label}</label>
      ${keyed(
        this.agencies,
        html`<div class="usa-combo-box">
          <select class="usa-select" id=${this.inputId} name="agency">
            <option value=""></option>
            ${repeat(
              this.agencies,
              (name) => name,
              (name) =>
                html`<option value=${name} ?selected=${name === this.value}>
                  ${name}
                </option>`,
            )}
          </select>
        </div>`,
      )}
    `;
  }

  protected updated() {
    const root = this.querySelector<HTMLElement>(".usa-combo-box");
    if (root && !root.querySelector(".usa-combo-box__input")) {
      comboBox.enhanceComboBox(root);
      root
        .querySelector("select")
        ?.addEventListener("change", this.handleChange);
    }
  }

  private handleChange = (event: Event) => {
    this.value = (event.target as HTMLSelectElement).value;
    this.dispatchEvent(
      new CustomEvent("agency-change", {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      }),
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "agency-picker": AgencyPicker;
  }
}
