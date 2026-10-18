import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
// @ts-ignore -- USWDS ships no type declarations
import comboBox from '@uswds/uswds/js/usa-combo-box';

let nextId = 0;

/**
 * USWDS combo box for choosing one agency from a list.
 *
 * Renders into light DOM so the global USWDS CSS applies. The USWDS combo box
 * JS is imported here and attached to this element, so do not also load the
 * full uswds.min.js bundle on the page (handlers would run twice).
 *
 * @fires agency-change - `detail.value` is the selected agency ('' if cleared)
 */
@customElement('agency-picker')
export class AgencyPicker extends LitElement {
  /** Agency names to choose from. */
  @property({ type: Array }) agencies: string[] = [];

  /** Visible label text. */
  @property() label = 'Agency';

  /** Form field name of the underlying select. */
  @property() name = 'agency';

  /** Currently selected agency, or '' for none. */
  @property() value = '';

  @property() placeholder = '';

  @property({ type: Boolean }) required = false;

  @property({ type: Boolean }) disabled = false;

  private readonly inputId = `agency-picker-${nextId++}`;

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    comboBox.on(this);
  }

  disconnectedCallback() {
    comboBox.off(this);
    super.disconnectedCallback();
  }

  protected updated() {
    // USWDS rewrites the markup it enhances, so enhance after each render.
    // It is a no-op for a combo box that is already enhanced.
    const el = this.querySelector('.usa-combo-box');
    if (el) comboBox.enhanceComboBox(el);
  }

  private onChange(e: Event) {
    const target = e.target as HTMLElement;
    // USWDS also fires "change" from its text input; only the select holds the value.
    if (!target.matches('select')) return;
    this.value = (target as HTMLSelectElement).value;
    this.dispatchEvent(
      new CustomEvent('agency-change', {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    // Keying on the list gives a fresh DOM subtree when agencies change, since
    // Lit can't patch markup that USWDS has already rewritten.
    return keyed(
      this.agencies,
      html`
        <label class="usa-label" for=${this.inputId}>${this.label}</label>
        <div
          class="usa-combo-box"
          data-default-value=${this.value || nothing}
          data-placeholder=${this.placeholder || nothing}
          @change=${this.onChange}
        >
          <select
            class="usa-select"
            id=${this.inputId}
            name=${this.name}
            ?required=${this.required}
            ?disabled=${this.disabled}
          >
            <option value="">Select an agency</option>
            ${this.agencies.map(
              (agency) => html`<option value=${agency}>${agency}</option>`,
            )}
          </select>
        </div>
      `,
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'agency-picker': AgencyPicker;
  }
}
