import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

let nextId = 0;

/**
 * USWDS confirmation modal plus its opener button.
 *
 * Renders into light DOM so the global USWDS CSS applies. The page must load
 * uswds-init.js in <head> and uswds.min.js before </body>; USWDS JS wires up
 * `data-open-modal` / `data-close-modal`.
 *
 * Events: `confirm` and `cancel` (bubbling, composed).
 */
@customElement('confirm-dialog')
export class ConfirmDialog extends LitElement {
  @property() heading = 'Are you sure?';
  @property() message = 'This action cannot be undone.';
  @property({ attribute: 'open-label' }) openLabel = 'Open dialog';
  @property({ attribute: 'confirm-label' }) confirmLabel = 'Confirm';
  @property({ attribute: 'cancel-label' }) cancelLabel = 'Cancel';

  private readonly uid = `confirm-dialog-${++nextId}`;

  protected createRenderRoot() {
    return this;
  }

  private emit(name: 'confirm' | 'cancel') {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  render() {
    const modalId = `${this.uid}-modal`;
    const headingId = `${this.uid}-heading`;
    const descId = `${this.uid}-desc`;
    return html`
      <button
        type="button"
        class="usa-button"
        aria-controls=${modalId}
        data-open-modal
      >
        ${this.openLabel}
      </button>

      <div
        class="usa-modal"
        id=${modalId}
        aria-labelledby=${headingId}
        aria-describedby=${descId}
        data-force-action
      >
        <div class="usa-modal__content">
          <div class="usa-modal__main">
            <h2 class="usa-modal__heading" id=${headingId}>${this.heading}</h2>
            <div class="usa-prose">
              <p id=${descId}>${this.message}</p>
            </div>
            <div class="usa-modal__footer">
              <ul class="usa-button-group">
                <li class="usa-button-group__item">
                  <button
                    type="button"
                    class="usa-button"
                    data-close-modal
                    @click=${() => this.emit('confirm')}
                  >
                    ${this.confirmLabel}
                  </button>
                </li>
                <li class="usa-button-group__item">
                  <button
                    type="button"
                    class="usa-button usa-button--unstyled padding-105 text-center"
                    data-close-modal
                    @click=${() => this.emit('cancel')}
                  >
                    ${this.cancelLabel}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'confirm-dialog': ConfirmDialog;
  }
}
