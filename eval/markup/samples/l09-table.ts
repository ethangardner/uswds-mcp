import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

export interface DataTableColumn {
  key: string;
  label: string;
  /** Defaults to true. */
  sortable?: boolean;
  /** Right-aligns the column and sorts numerically. */
  numeric?: boolean;
}

export type DataTableRow = Record<string, unknown>;

type SortDirection = 'ascending' | 'descending';

/**
 * Sortable USWDS table. Renders into light DOM so global USWDS CSS applies.
 * Sorting is handled here (not by USWDS JS) so Lit owns the DOM.
 *
 * To sort a formatted cell by a raw value (e.g. "$1,200" by 1200), add a row
 * key named `${key}__sort` alongside `key`.
 */
@customElement('data-table')
export class DataTable extends LitElement {
  @property({ type: Array }) columns: DataTableColumn[] = [];
  @property({ type: Array }) rows: DataTableRow[] = [];
  @property() caption = '';

  @property({ attribute: 'sort-key' }) sortKey?: string;
  @property({ attribute: 'sort-direction' }) sortDirection: SortDirection = 'ascending';

  @property({ type: Boolean }) striped = false;
  @property({ type: Boolean }) borderless = false;
  @property({ type: Boolean }) compact = false;
  @property({ type: Boolean }) scrollable = false;

  @state() private announcement = '';

  protected createRenderRoot() {
    return this;
  }

  private sortedRows(): DataTableRow[] {
    const col = this.columns.find((c) => c.key === this.sortKey);
    if (!col) return this.rows;
    const dir = this.sortDirection === 'ascending' ? 1 : -1;
    const raw = (r: DataTableRow) => r[`${col.key}__sort`] ?? r[col.key];
    return [...this.rows].sort((a, b) => {
      const x = raw(a);
      const y = raw(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (col.numeric || (typeof x === 'number' && typeof y === 'number')) {
        return (Number(x) - Number(y)) * dir;
      }
      return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }

  private nextDirection(col: DataTableColumn): SortDirection {
    return this.sortKey === col.key && this.sortDirection === 'ascending' ? 'descending' : 'ascending';
  }

  private sortBy(col: DataTableColumn) {
    const dir = this.nextDirection(col);
    this.sortKey = col.key;
    this.sortDirection = dir;
    this.announcement = `The table named “${this.caption}” is now sorted by ${col.label} in ${dir} order.`;
    this.dispatchEvent(
      new CustomEvent('sort-change', { detail: { key: col.key, direction: dir }, bubbles: true, composed: true }),
    );
  }

  private renderSortIcon() {
    return html`<svg class="usa-icon" aria-hidden="true" focusable="false" role="img"
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <g class="descending" fill="transparent">
        <path d="M17 17L15.59 15.59L12.9999 18.17V2H10.9999V18.17L8.41 15.58L7 17L11.9999 22L17 17Z"></path>
      </g>
      <g class="ascending" fill="transparent">
        <path transform="rotate(180, 12, 12)"
          d="M17 17L15.59 15.59L12.9999 18.17V2H10.9999V18.17L8.41 15.58L7 17L11.9999 22L17 17Z"></path>
      </g>
      <g class="unsorted" fill="transparent">
        <polygon points="15.17 15 13 17.17 13 6.83 15.17 9 16.58 7.59 12 3 7.41 7.59 8.83 9 11 6.83 11 17.17 8.83 15 7.42 16.41 12 21 16.59 16.41 15.17 15"></polygon>
      </g>
    </svg>`;
  }

  private renderHeader(col: DataTableColumn) {
    const align = col.numeric ? 'text-right' : nothing;
    if (col.sortable === false) {
      return html`<th scope="col" class=${align}>${col.label}</th>`;
    }
    const active = this.sortKey === col.key;
    const next = this.nextDirection(col);
    const title = `Click to sort by ${col.label} in ${next} order.`;
    return html`<th
      scope="col"
      data-sortable
      class=${align}
      aria-sort=${active ? this.sortDirection : 'none'}
    >
      <button
        type="button"
        class="usa-table__header__button"
        title=${title}
        aria-label=${`${col.label}, sortable column, currently ${active ? this.sortDirection : 'unsorted'}. ${title}`}
        @click=${() => this.sortBy(col)}
      >
        ${col.label} ${this.renderSortIcon()}
      </button>
    </th>`;
  }

  protected render() {
    const rows = this.sortedRows();
    const tableClasses = {
      'usa-table': true,
      'usa-table--striped': this.striped,
      'usa-table--borderless': this.borderless,
      'usa-table--compact': this.compact,
    };

    const table = html`<table class=${classMap(tableClasses)}>
      ${this.caption ? html`<caption>${this.caption}</caption>` : nothing}
      <thead>
        <tr>
          ${this.columns.map((c) => this.renderHeader(c))}
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          (row) => html`<tr>
            ${this.columns.map((c) => {
              const sortValue = row[`${c.key}__sort`];
              return html`<td
                class=${c.numeric ? 'text-right' : nothing}
                data-sort-value=${sortValue != null ? String(sortValue) : nothing}
                ?data-sort-active=${this.sortKey === c.key}
              >
                ${row[c.key] ?? ''}
              </td>`;
            })}
          </tr>`,
        )}
      </tbody>
    </table>`;

    return html`
      ${this.scrollable
        ? html`<div class="usa-table-container--scrollable" tabindex="0">${table}</div>`
        : html`<div class="usa-table-container">${table}</div>`}
      <div class="usa-sr-only usa-table__announcement-region" aria-live="polite">${this.announcement}</div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'data-table': DataTable;
  }
}
