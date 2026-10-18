import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';

export interface FaqItem {
  question: string;
  answer: string;
}

let instanceCount = 0;

/**
 * Renders FAQ items as a USWDS accordion.
 *
 * Renders into light DOM so global USWDS CSS applies. Toggle behavior is
 * handled here, so do not also let USWDS accordion JS bind to this
 * component's buttons (it would toggle twice).
 */
@customElement('faq-accordion')
export class FaqAccordion extends LitElement {
  @property({ type: Array }) items: FaqItem[] = [];

  /** Allow more than one section open at once. */
  @property({ type: Boolean }) multiselectable = false;

  @state() private openIndexes = new Set<number>();

  private readonly uid = `faq-accordion-${++instanceCount}`;

  protected createRenderRoot() {
    return this;
  }

  private toggle(index: number) {
    const open = new Set(this.multiselectable ? this.openIndexes : []);
    if (this.openIndexes.has(index)) {
      open.delete(index);
    } else {
      open.add(index);
    }
    this.openIndexes = open;
  }

  render() {
    return html`
      <div
        class="usa-accordion ${this.multiselectable ? 'usa-accordion--multiselectable' : ''}"
        ?data-allow-multiple=${this.multiselectable}
      >
        ${repeat(
          this.items,
          (_item, i) => i,
          (item, i) => {
            const id = `${this.uid}-${i}`;
            const expanded = this.openIndexes.has(i);
            return html`
              <h4 class="usa-accordion__heading">
                <button
                  type="button"
                  class="usa-accordion__button"
                  aria-expanded=${expanded ? 'true' : 'false'}
                  aria-controls=${id}
                  @click=${() => this.toggle(i)}
                >
                  ${item.question}
                </button>
              </h4>
              <div id=${id} class="usa-accordion__content usa-prose" ?hidden=${!expanded}>
                <p>${item.answer}</p>
              </div>
            `;
          },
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
