import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('form-steps')
export class FormSteps extends LitElement {
  @property({ type: Array }) steps: string[] = [];

  /** Zero-based index of the current step. */
  @property({ type: Number }) current = 0;

  // Render into light DOM so global USWDS CSS applies.
  protected createRenderRoot() {
    return this;
  }

  render() {
    const total = this.steps.length;
    if (!total) return html``;
    const current = Math.min(Math.max(this.current, 0), total - 1);

    return html`
      <div class="usa-step-indicator" aria-label="progress">
        <ol class="usa-step-indicator__segments">
          ${this.steps.map((label, i) => {
            const state =
              i < current ? 'complete' : i === current ? 'current' : '';
            return html`
              <li
                class="usa-step-indicator__segment ${state
                  ? `usa-step-indicator__segment--${state}`
                  : ''}"
                aria-current=${i === current ? 'true' : nothing}
              >
                <span class="usa-step-indicator__segment-label"
                  >${label}
                  ${state === 'current'
                    ? ''
                    : html`<span class="usa-sr-only"
                        >${state === 'complete'
                          ? 'completed'
                          : 'not completed'}</span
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
            <span class="usa-step-indicator__heading-text"
              >${this.steps[current]}</span
            >
          </h4>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'form-steps': FormSteps;
  }
}
