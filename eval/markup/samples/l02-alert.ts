import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export type AlertType = 'info' | 'warning' | 'error' | 'success';

const ROLES: Record<AlertType, string> = {
  error: 'alert',
  success: 'status',
  info: 'region',
  warning: 'region',
};

const LABELS: Record<AlertType, string> = {
  error: 'Error',
  success: 'Success',
  info: 'Information',
  warning: 'Warning',
};

/**
 * USWDS alert. Renders into light DOM so global USWDS CSS applies.
 * Child content is moved into the alert body text.
 *
 * <app-alert type="error" heading="Error status">Message</app-alert>
 */
@customElement('app-alert')
export class AppAlert extends LitElement {
  @property({ reflect: true }) type: AlertType = 'info';
  @property() heading = '';
  @property({ type: Boolean, reflect: true }) slim = false;

  private _content: Node[] = [];

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    // Capture authored children once, before Lit renders alongside them.
    if (this._content.length === 0) {
      this._content = Array.from(this.childNodes);
      this._content.forEach((n) => n.parentNode?.removeChild(n));
    }
    super.connectedCallback();
  }

  render() {
    const type: AlertType = type_in(this.type) ? this.type : 'info';
    const role = ROLES[type];
    const classes = [
      'usa-alert',
      `usa-alert--${type}`,
      this.slim ? 'usa-alert--slim' : '',
    ]
      .filter(Boolean)
      .join(' ');
    // role="region" requires an accessible name.
    const label = role === 'region' ? this.heading || LABELS[type] : undefined;
    const hasContent = this._content.some(
      (n) => n.nodeType !== Node.TEXT_NODE || n.textContent?.trim(),
    );

    return html`
      <div class=${classes} role=${role} aria-label=${label ?? nothing}>
        <div class="usa-alert__body">
          ${this.heading
            ? html`<h4 class="usa-alert__heading">${this.heading}</h4>`
            : nothing}
          ${hasContent
            ? html`<p class="usa-alert__text">${this._content}</p>`
            : nothing}
        </div>
      </div>
    `;
  }
}

function type_in(t: string): t is AlertType {
  return t in ROLES;
}

declare global {
  interface HTMLElementTagNameMap {
    'app-alert': AppAlert;
  }
}
