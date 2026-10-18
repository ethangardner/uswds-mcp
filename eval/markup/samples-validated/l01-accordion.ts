import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export interface FaqItem {
  question: string;
  answer: string;
}

let instanceCount = 0;

/**
 * USWDS accordion for FAQ items. Renders into light DOM so global USWDS CSS
 * applies. Expand/collapse relies on the USWDS JS bundle's delegated click
 * handler; because this content is rendered after USWDS initializes, the
 * initial aria-expanded / hidden state is set here.
 */
@customElement('faq-accordion')
export class FaqAccordion extends LitElement {
  @property({ type: Array }) items: FaqItem[] = [];
  @property({ type: Boolean, attribute: 'allow-multiple' }) allowMultiple = false;
  @property({ type: Boolean }) bordered = false;

  private readonly uid = `faq-accordion-${++instanceCount}`;

  protected createRenderRoot() {
    return this;
  }

  // Mirror what USWDS JS does at init: hide content whose button is collapsed.
  // Done in script (not the template) so content stays visible if JS fails.
  protected updated() {
    this.querySelectorAll<HTMLButtonElement>('.usa-accordion__button').forEach((button) => {
      const content = this.querySelector<HTMLElement>(`#${button.getAttribute('aria-controls')}`);
      if (content) content.hidden = button.getAttribute('aria-expanded') !== 'true';
    });
  }

  render() {
    if (!this.items?.length) return html``;
    return html`
      <div
        class="usa-accordion ${this.bordered ? 'usa-accordion--bordered' : ''}"
        ?data-allow-multiple=${this.allowMultiple}
      >
        ${this.items.map(
          (item, i) => html`
            <h4 class="usa-accordion__heading">
              <button
                type="button"
                class="usa-accordion__button"
                aria-expanded="false"
                aria-controls="${this.uid}-${i}"
              >
                ${item.question}
              </button>
            </h4>
            <div id="${this.uid}-${i}" class="usa-accordion__content usa-prose">
              <p>${item.answer}</p>
            </div>
          `
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'faq-accordion': FaqAccordion;
  }
}
