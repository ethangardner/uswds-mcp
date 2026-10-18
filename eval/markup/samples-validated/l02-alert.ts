import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export type AlertType = 'info' | 'warning' | 'error' | 'success';

/**
 * USWDS alert. Renders into light DOM so global USWDS CSS applies.
 * Child content of the element is used as the alert text.
 *
 * <app-alert type="warning" heading="Careful">Body text</app-alert>
 */
@customElement('app-alert')
export class AppAlert extends LitElement {
  @property({ type: String }) type: AlertType = 'info';
  @property({ type: String }) heading = '';
  @property({ type: Boolean }) slim = false;

  private _content: Node[] | null = null;

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    // Light DOM has no slots: capture author-provided children once, before first render.
    if (this._content === null) {
      this._content = Array.from(this.childNodes);
    }
    super.connectedCallback();
  }

  render() {
    const type: AlertType = ['info', 'warning', 'error', 'success'].includes(this.type)
      ? this.type
      : 'info';
    const classes = ['usa-alert', `usa-alert--${type}`, this.slim ? 'usa-alert--slim' : '']
      .filter(Boolean)
      .join(' ');
    const hasContent = (this._content ?? []).some(
      (n) => n.nodeType !== Node.TEXT_NODE || n.textContent?.trim(),
    );
    // Errors and warnings are announced immediately; others are polite status messages.
    const role = type === 'error' || type === 'warning' ? 'alert' : 'status';

    return html`
      <div class=${classes} role=${role}>
        <div class="usa-alert__body">
          ${this.heading ? html`<h4 class="usa-alert__heading">${this.heading}</h4>` : nothing}
          ${hasContent ? html`<p class="usa-alert__text">${this._content}</p>` : nothing}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-alert': AppAlert;
  }
}
