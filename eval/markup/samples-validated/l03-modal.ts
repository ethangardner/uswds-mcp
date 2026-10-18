import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

let nextId = 0;

/**
 * USWDS modal with an opener button, heading, message, and Confirm/Cancel buttons.
 * Renders into light DOM so global USWDS CSS applies. Requires the USWDS JS bundle
 * (uswds.min.js) to be loaded so `data-open-modal` / `data-close-modal` work.
 *
 * Fires `confirm` or `cancel` when the matching button is clicked.
 */
@customElement('confirm-dialog')
export class ConfirmDialog extends LitElement {
  @property() heading = 'Are you sure?';
  @property() message = 'This action cannot be undone.';
  @property({ attribute: 'open-label' }) openLabel = 'Open dialog';
  @property({ attribute: 'confirm-label' }) confirmLabel = 'Confirm';
  @property({ attribute: 'cancel-label' }) cancelLabel = 'Cancel';
  @property({ attribute: 'sprite-path' }) spritePath = '/assets/img/sprite.svg';

  private readonly uid = `confirm-dialog-${nextId++}`;

  protected createRenderRoot() {
    return this;
  }

  private emit(name: 'confirm' | 'cancel') {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  render() {
    const modalId = `${this.uid}-modal`;
    const headingId = `${this.uid}-heading`;
    const descId = `${this.uid}-description`;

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
          <button
            type="button"
            class="usa-button usa-modal__close"
            aria-label="Close this window"
            data-close-modal
            @click=${() => this.emit('cancel')}
          >
            <svg class="usa-icon" aria-hidden="true" focusable="false" role="img">
              <use href="${this.spritePath}#close"></use>
            </svg>
          </button>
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
