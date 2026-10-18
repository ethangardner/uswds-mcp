import { LitElement, html, nothing, svg } from 'lit';
import { customElement, property } from 'lit/decorators.js';

type Slot = number | 'overflow';

/**
 * USWDS pagination for a bounded set of pages.
 *
 * Renders into light DOM so global USWDS CSS applies. Follows the USWDS slot
 * behavior: at most seven slots, first and last page always shown, current page
 * with its neighbors, and overflow indicators (ellipses) only in slots 2 and 6.
 *
 * Fires a `page-change` CustomEvent (detail: { page }) when a page link is
 * activated. Links use `?page=N` hrefs so they still work without JS handling;
 * the default navigation is prevented in favor of the event.
 */
@customElement('results-pagination')
export class ResultsPagination extends LitElement {
  @property({ type: Number, attribute: 'current-page' }) currentPage = 1;
  @property({ type: Number, attribute: 'total-pages' }) totalPages = 1;
  /** Accessible name for the <nav>; must be unique if several are on a page. */
  @property({ attribute: 'aria-label-text' }) label = 'Pagination';
  /** Path to the USWDS icon sprite. */
  @property({ attribute: 'sprite-url' }) spriteUrl = '/assets/img/sprite.svg';

  protected createRenderRoot() {
    return this;
  }

  private get current() {
    const total = this.total;
    return Math.min(Math.max(Math.trunc(this.currentPage) || 1, 1), total);
  }

  private get total() {
    return Math.max(Math.trunc(this.totalPages) || 1, 1);
  }

  private slots(): Slot[] {
    const total = this.total;
    const c = this.current;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (c <= 4) return [1, 2, 3, 4, 5, 'overflow', total];
    if (c >= total - 3) {
      return [1, 'overflow', total - 4, total - 3, total - 2, total - 1, total];
    }
    return [1, 'overflow', c - 1, c, c + 1, 'overflow', total];
  }

  private href(page: number) {
    return `?page=${page}`;
  }

  private go(e: Event, page: number) {
    e.preventDefault();
    if (page === this.current) return;
    this.currentPage = page;
    this.dispatchEvent(
      new CustomEvent('page-change', {
        detail: { page },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private arrow(kind: 'previous' | 'next', page: number) {
    const isPrev = kind === 'previous';
    const icon = svg`<svg class="usa-icon" aria-hidden="true" role="img">
      <use href="${this.spriteUrl}#${isPrev ? 'navigate_before' : 'navigate_next'}"></use>
    </svg>`;
    const text = html`<span class="usa-pagination__link-text">${isPrev ? 'Previous' : 'Next'}</span>`;
    return html`
      <li class="usa-pagination__item usa-pagination__arrow">
        <a
          href=${this.href(page)}
          class="usa-pagination__link usa-pagination__${kind}-page"
          aria-label="${isPrev ? 'Previous' : 'Next'} page"
          @click=${(e: Event) => this.go(e, page)}
        >
          ${isPrev ? html`${icon}${text}` : html`${text}${icon}`}
        </a>
      </li>
    `;
  }

  private pageItem(page: number) {
    const isCurrent = page === this.current;
    const isLast = page === this.total && this.total > 1;
    const label = isLast ? `Last page, page ${page}` : `Page ${page}`;
    return html`
      <li class="usa-pagination__item usa-pagination__page-no">
        <a
          href=${this.href(page)}
          class="usa-pagination__button ${isCurrent ? 'usa-current' : ''}"
          aria-label=${label}
          aria-current=${isCurrent ? 'page' : nothing}
          @click=${(e: Event) => this.go(e, page)}
        >${page}</a>
      </li>
    `;
  }

  render() {
    const c = this.current;
    return html`
      <nav aria-label=${this.label} class="usa-pagination">
        <ul class="usa-pagination__list">
          ${c > 1 ? this.arrow('previous', c - 1) : nothing}
          ${this.slots().map((s) =>
            s === 'overflow'
              ? html`<li class="usa-pagination__item usa-pagination__overflow" role="presentation"><span>…</span></li>`
              : this.pageItem(s),
          )}
          ${c < this.total ? this.arrow('next', c + 1) : nothing}
        </ul>
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'results-pagination': ResultsPagination;
  }
}
