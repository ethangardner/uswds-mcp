import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

type Errors = { name?: string; contact?: string; terms?: string };

@customElement('contact-form')
export class ContactForm extends LitElement {
  // Render into light DOM so global USWDS CSS applies.
  protected createRenderRoot() {
    return this;
  }

  @state() private errors: Errors = {};

  private onSubmit(e: Event) {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const errors: Errors = {};
    if (!String(data.get('name') ?? '').trim()) errors.name = 'Enter your name';
    if (!data.get('contact')) errors.contact = 'Select a preferred contact method';
    if (!data.get('terms')) errors.terms = 'You must accept the terms to continue';
    this.errors = errors;

    if (Object.keys(errors).length === 0) {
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

    // Move focus to the first invalid control once the error state has rendered.
    this.updateComplete.then(() => {
      this.querySelector<HTMLElement>(
        '.usa-input--error, [aria-invalid="true"]',
      )?.focus();
    });
  }

  private errorMessage(id: string, message?: string) {
    return message
      ? html`<span class="usa-error-message" id=${id} role="alert">${message}</span>`
      : nothing;
  }

  render() {
    const { name, contact, terms } = this.errors;

    return html`
      <form class="usa-form" novalidate @submit=${this.onSubmit}>
        <div class="usa-form-group ${name ? 'usa-form-group--error' : ''}">
          <label class="usa-label ${name ? 'usa-label--error' : ''}" for="cf-name">
            Name <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          ${this.errorMessage('cf-name-error', name)}
          <input
            class="usa-input ${name ? 'usa-input--error' : ''}"
            id="cf-name"
            name="name"
            type="text"
            autocomplete="name"
            required
            aria-invalid=${name ? 'true' : 'false'}
            aria-describedby=${name ? 'cf-name-error' : nothing}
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
            ${this.errorMessage('cf-contact-error', contact)}
            <div class="usa-radio">
              <input
                class="usa-radio__input"
                id="cf-contact-email"
                type="radio"
                name="contact"
                value="email"
                required
                aria-invalid=${contact ? 'true' : 'false'}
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
              />
              <label class="usa-radio__label" for="cf-contact-phone">Phone</label>
            </div>
          </fieldset>
        </div>

        <div class="usa-form-group ${terms ? 'usa-form-group--error' : ''}">
          ${this.errorMessage('cf-terms-error', terms)}
          <div class="usa-checkbox">
            <input
              class="usa-checkbox__input"
              id="cf-terms"
              type="checkbox"
              name="terms"
              value="accepted"
              required
              aria-invalid=${terms ? 'true' : 'false'}
              aria-describedby=${terms ? 'cf-terms-error' : nothing}
            />
            <label class="usa-checkbox__label" for="cf-terms">
              I agree to the terms and conditions
              <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
            </label>
          </div>
        </div>

        <button class="usa-button" type="submit">Submit</button>
      </form>
    `;
  }
}

declare global {
  interface HTMLElementTagMap {
    'contact-form': ContactForm;
  }
}
