import { LitElement, html, nothing } from 'lit';

/**
 * USWDS step indicator.
 *
 * Renders into light DOM so the global USWDS stylesheet applies.
 *
 * @example
 * <form-steps .steps=${['Personal', 'Address', 'Review']} current="1"></form-steps>
 */
export class FormSteps extends LitElement {
  static properties = {
    steps: { attribute: false },
    current: { type: Number },
  };

  declare steps: string[];
  /** Zero-based index of the current step. */
  declare current: number;

  constructor() {
    super();
    this.steps = [];
    this.current = 0;
  }

  protected createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  render() {
    const total = this.steps.length;
    if (total === 0) return nothing;

    const current = Math.min(Math.max(Math.trunc(this.current) || 0, 0), total - 1);

    return html`
      <div class="usa-step-indicator" aria-label="progress">
        <ol class="usa-step-indicator__segments">
          ${this.steps.map((label, i) => {
            const status = i < current ? 'complete' : i === current ? 'current' : 'pending';
            return html`
              <li
                class="usa-step-indicator__segment usa-step-indicator__segment--${status}"
                aria-current=${status === 'current' ? 'true' : nothing}
              >
                <span class="usa-step-indicator__segment-label"
                  >${label}${status === 'current'
                    ? nothing
                    : html`<span class="usa-sr-only"
                        >${status === 'complete' ? ' completed' : ' not completed'}</span
                      >`}</span
                >
              </li>
            `;
          })}
        </ol>
        <div class="usa-step-indicator__header">
          <h4 class="usa-step-indicator__heading">
            <span class="usa-step-indicator__heading-counter">
              <span class="usa-sr-only">Step</span>
              <span class="usa-step-indicator__current-step">${current + 1}</span>
              <span class="usa-step-indicator__total-steps">of ${total}</span>
            </span>
            <span class="usa-step-indicator__heading-text">${this.steps[current]}</span>
          </h4>
        </div>
      </div>
    `;
  }
}

customElements.define('form-steps', FormSteps);

declare global {
  interface HTMLElementTagNameMap {
    'form-steps': FormSteps;
  }
}
