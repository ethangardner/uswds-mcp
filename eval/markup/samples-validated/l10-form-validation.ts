import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

type Field = 'name' | 'contact' | 'terms';

const MESSAGES: Record<Field, string> = {
  name: 'Enter your name',
  contact: 'Select a preferred contact method',
  terms: 'You must agree to the terms to continue',
};

@customElement('contact-form')
export class ContactForm extends LitElement {
  @state() private errors: Partial<Record<Field, string>> = {};
  @state() private submitted = false;

  // Light DOM so global USWDS CSS and JS apply.
  protected createRenderRoot() {
    return this;
  }

  private onSubmit(e: Event) {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const errors: Partial<Record<Field, string>> = {};
    if (!String(data.get('name') ?? '').trim()) errors.name = MESSAGES.name;
    if (!data.get('contact')) errors.contact = MESSAGES.contact;
    if (!data.get('terms')) errors.terms = MESSAGES.terms;

    this.errors = errors;
    this.submitted = Object.keys(errors).length === 0;

    if (this.submitted) {
      this.dispatchEvent(
        new CustomEvent('contact-submit', {
          detail: {
            name: String(data.get('name')).trim(),
            contact: data.get('contact'),
            terms: true,
          },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    // Move focus to the first invalid field once it has re-rendered.
    this.updateComplete.then(() => {
      const first = this.querySelector<HTMLElement>('[aria-invalid="true"], .usa-form-group--error input');
      first?.focus();
    });
  }

  private clearError(field: Field) {
    if (!this.errors[field]) return;
    const { [field]: _removed, ...rest } = this.errors;
    this.errors = rest;
  }

  render() {
    const { name, contact, terms } = this.errors;
    return html`
      <form class="usa-form" novalidate @submit=${this.onSubmit}>
        ${this.submitted
          ? html`<div class="usa-alert usa-alert--success usa-alert--slim" role="status">
              <div class="usa-alert__body">
                <p class="usa-alert__text">Thanks, your preferences were submitted.</p>
              </div>
            </div>`
          : nothing}

        <div class="usa-form-group ${name ? 'usa-form-group--error' : ''}">
          <label class="usa-label ${name ? 'usa-label--error' : ''}" for="cf-name">
            Name <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          ${name
            ? html`<span class="usa-error-message" id="cf-name-error">${name}</span>`
            : nothing}
          <input
            class="usa-input ${name ? 'usa-input--error' : ''}"
            id="cf-name"
            name="name"
            type="text"
            autocomplete="name"
            required
            aria-required="true"
            aria-invalid=${name ? 'true' : 'false'}
            aria-describedby=${name ? 'cf-name-error' : nothing}
            @input=${() => this.clearError('name')}
          />
        </div>

        <div class="usa-form-group ${contact ? 'usa-form-group--error' : ''}">
          <fieldset
            class="usa-fieldset"
            aria-describedby=${contact ? 'cf-contact-error' : nothing}
          >
            <legend class="usa-legend ${contact ? 'usa-label--error' : ''}">
              Preferred contact method
              <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
            </legend>
            ${contact
              ? html`<span class="usa-error-message" id="cf-contact-error">${contact}</span>`
              : nothing}
            <div class="usa-radio">
              <input
                class="usa-radio__input"
                id="cf-contact-email"
                type="radio"
                name="contact"
                value="email"
                required
                aria-invalid=${contact ? 'true' : 'false'}
                @change=${() => this.clearError('contact')}
              />
              <label class="usa-radio__label" for="cf-contact-email">Email</label>
            </div>
            <div class="usa-radio">
              <input
                class="usa-radio__input"
                id="cf-contact-phone"
                type="radio"
                name="contact"
                value="phone"
                required
                aria-invalid=${contact ? 'true' : 'false'}
                @change=${() => this.clearError('contact')}
              />
              <label class="usa-radio__label" for="cf-contact-phone">Phone</label>
            </div>
          </fieldset>
        </div>

        <div class="usa-form-group ${terms ? 'usa-form-group--error' : ''}">
          ${terms
            ? html`<span class="usa-error-message" id="cf-terms-error">${terms}</span>`
            : nothing}
          <div class="usa-checkbox">
            <input
              class="usa-checkbox__input"
              id="cf-terms"
              type="checkbox"
              name="terms"
              value="agreed"
              required
              aria-required="true"
              aria-invalid=${terms ? 'true' : 'false'}
              aria-describedby=${terms ? 'cf-terms-error' : nothing}
              @change=${() => this.clearError('terms')}
            />
            <label class="usa-checkbox__label" for="cf-terms">
              I agree to the terms and conditions
              <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
            </label>
          </div>
        </div>

        <button type="submit" class="usa-button">Submit</button>
      </form>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'contact-form': ContactForm;
  }
}
