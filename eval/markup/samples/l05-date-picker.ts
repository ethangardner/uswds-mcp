import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
// USWDS ships its behaviors as modules; the date picker must be activated
// manually because this markup is rendered after DOMContentLoaded.
import datePicker from '@uswds/uswds/js/usa-date-picker';

let nextId = 0;

/**
 * USWDS date picker.
 *
 * Renders into light DOM so the global USWDS stylesheet applies.
 * `minDate` / `maxDate` use the ISO format `YYYY-MM-DD`.
 */
@customElement('appointment-date')
export class AppointmentDate extends LitElement {
  @property() label = 'Appointment date';
  @property({ attribute: 'min-date' }) minDate?: string;
  @property({ attribute: 'max-date' }) maxDate?: string;

  private readonly uid = `appointment-date-${nextId++}`;

  protected createRenderRoot() {
    return this;
  }

  protected firstUpdated() {
    datePicker.on(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    datePicker.off(this);
  }

  render() {
    const labelId = `${this.uid}-label`;
    const hintId = `${this.uid}-hint`;
    return html`
      <div class="usa-form-group">
        <label class="usa-label" id=${labelId} for=${this.uid}>${this.label}</label>
        <div class="usa-hint" id=${hintId}>mm/dd/yyyy</div>
        <div
          class="usa-date-picker"
          data-min-date=${ifDefined(this.minDate || undefined)}
          data-max-date=${ifDefined(this.maxDate || undefined)}
        >
          <input
            class="usa-input"
            id=${this.uid}
            name="appointment-date"
            type="text"
            aria-describedby=${hintId}
          />
        </div>
      </div>
      ${nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'appointment-date': AppointmentDate;
  }
}
