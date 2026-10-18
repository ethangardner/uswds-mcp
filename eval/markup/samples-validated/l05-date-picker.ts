import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
// USWDS ships the date picker behavior as a standalone module.
import datePicker from '@uswds/uswds/js/usa-date-picker';

let instanceCount = 0;

@customElement('appointment-date')
export class AppointmentDate extends LitElement {
  @property() label = 'Appointment date';
  /** Earliest selectable date, formatted YYYY-MM-DD. */
  @property({ attribute: 'min-date' }) minDate?: string;
  /** Latest selectable date, formatted YYYY-MM-DD. */
  @property({ attribute: 'max-date' }) maxDate?: string;

  private readonly uid = `appointment-date-${++instanceCount}`;

  // Render into light DOM so the global USWDS CSS applies.
  protected createRenderRoot() {
    return this;
  }

  protected firstUpdated() {
    // USWDS builds the calendar button and dialog around the input.
    // min/max are read from data attributes at interaction time, so later
    // property changes still take effect.
    datePicker.on(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    datePicker.off(this);
  }

  protected render() {
    return html`
      <div class="usa-form-group">
        <label class="usa-label" id="${this.uid}-label" for="${this.uid}">
          ${this.label}
        </label>
        <div class="usa-hint" id="${this.uid}-hint">mm/dd/yyyy</div>
        <div
          class="usa-date-picker"
          data-min-date="${ifDefined(this.minDate)}"
          data-max-date="${ifDefined(this.maxDate)}"
        >
          <input
            class="usa-input"
            id="${this.uid}"
            name="appointment-date"
            type="text"
            aria-describedby="${this.uid}-hint"
          />
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'appointment-date': AppointmentDate;
  }
}
