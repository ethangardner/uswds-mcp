import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

type Slot = number | 'overflow';

/**
 * USWDS pagination for a bounded set of pages.
 *
 * Renders into the light DOM so global USWDS CSS applies. Follows the USWDS
 * seven-slot behavior: first and last pages are always shown, the current page
 * is always flanked by its neighbors, and skipped pages become ellipses.
 *
 * Fires a cancelable `page-change` event (detail: { page }) when a page link is
 * clicked. Links keep a real `href` (`?page=N` by default); call
 * `preventDefault()` on the event to handle navigation yourself.
 */
@customElement('results-pagination')
export class ResultsPagination extends LitElement {
  @property({ type: Number, attribute: 'current-page' }) currentPage = 1;
  @property({ type: Number, attribute: 'total-pages' }) totalPages = 1;
  /** Path to the USWDS icon sprite. */
  @property({ attribute: 'sprite-path' }) spritePath = '/assets/img/sprite.svg';
  /** Accessible name for the nav landmark; must be unique per page. */
  @property({ attribute: 'nav-label' }) navLabel = 'Pagination';
  /** Builds each link's href. */
  @property({ attribute: false }) hrefFor: (page: number) => string = (page) =>
    `?page=${page}`;

  protected createRenderRoot() {
    return this;
  }

  private get current() {
    const total = this.total;
    return Math.min(Math.max(Math.floor(this.currentPage) || 1, 1), total);
  }

  private get total() {
    return Math.max(Math.floor(this.totalPages) || 1, 1);
  }

  private slots(): Slot[] {
    const total = this.total;
    const current = this.current;
    const range = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => from + i);

    if (total <= 7) return range(1, total);
    if (current <= 4) return [...range(1, 5), 'overflow', total];
    if (current >= total - 3) return [1, 'overflow', ...range(total - 4, total)];
    return [1, 'overflow', current - 1, current, current + 1, 'overflow', total];
  }

  private go(e: Event, page: number) {
    const event = new CustomEvent('page-change', {
      detail: { page },
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    if (!this.dispatchEvent(event)) e.preventDefault();
  }

  private renderArrow(kind: 'previous' | 'next', page: number) {
    const label = kind === 'previous' ? 'Previous' : 'Next';
    const icon = kind === 'previous' ? 'navigate_before' : 'navigate_next';
    const text = html`<span class="usa-pagination__link-text">${label}</span>`;
    const svg = html`<svg class="usa-icon" aria-hidden="true" role="img">
      <use href="${this.spritePath}#${icon}"></use>
    </svg>`;
    return html`<li class="usa-pagination__item usa-pagination__arrow">
      <a
        href="${this.hrefFor(page)}"
        class="usa-pagination__link usa-pagination__${kind}-page"
        aria-label="${label} page"
        @click=${(e: Event) => this.go(e, page)}
      >
        ${kind === 'previous' ? html`${svg}${text}` : html`${text}${svg}`}
      </a>
    </li>`;
  }

  private renderSlot(slot: Slot) {
    if (slot === 'overflow') {
      return html`<li class="usa-pagination__item usa-pagination__overflow">
        <span>…</span>
      </li>`;
    }
    const isCurrent = slot === this.current;
    const isLast = slot === this.total;
    return html`<li class="usa-pagination__item usa-pagination__page-no">
      <a
        href="${this.hrefFor(slot)}"
        class="usa-pagination__button${isCurrent ? ' usa-current' : ''}"
        aria-label="${isLast && this.total > 1 ? `Last page, page ${slot}` : `Page ${slot}`}"
        aria-current="${isCurrent ? 'page' : nothing}"
        @click=${(e: Event) => this.go(e, slot)}
      >
        ${slot}
      </a>
    </li>`;
  }

  render() {
    const current = this.current;
    return html`<nav aria-label="${this.navLabel}" class="usa-pagination">
      <ul class="usa-pagination__list">
        ${current > 1 ? this.renderArrow('previous', current - 1) : nothing}
        ${this.slots().map((slot) => this.renderSlot(slot))}
        ${current < this.total ? this.renderArrow('next', current + 1) : nothing}
      </ul>
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'results-pagination': ResultsPagination;
  }
}
