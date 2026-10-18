import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

export interface DataTableColumn {
  /** Property name to read from each row. */
  key: string;
  /** Header text. */
  label: string;
  /** Whether the column can be sorted. Defaults to true. */
  sortable?: boolean;
  /** Right-align the column (for numeric data). */
  numeric?: boolean;
}

export type DataTableRow = Record<string, string | number | null | undefined>;

type SortDirection = 'ascending' | 'descending';

/**
 * Sortable USWDS table. Renders into light DOM so global USWDS CSS applies.
 * Sorting is handled here rather than by USWDS JS, which would mutate DOM
 * that Lit owns.
 */
@customElement('data-table')
export class DataTable extends LitElement {
  @property({ type: Array }) columns: DataTableColumn[] = [];
  @property({ type: Array }) rows: DataTableRow[] = [];
  @property() caption = '';

  @state() private sortKey: string | null = null;
  @state() private sortDir: SortDirection = 'ascending';
  @state() private announcement = '';

  protected createRenderRoot() {
    return this;
  }

  private get sortedRows(): DataTableRow[] {
    const key = this.sortKey;
    if (!key) return this.rows;
    const dir = this.sortDir === 'ascending' ? 1 : -1;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return [...this.rows].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av == null || av === '') return bv == null || bv === '' ? 0 : 1;
      if (bv == null || bv === '') return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return collator.compare(String(av), String(bv)) * dir;
    });
  }

  private sortBy(col: DataTableColumn) {
    if (this.sortKey === col.key) {
      this.sortDir = this.sortDir === 'ascending' ? 'descending' : 'ascending';
    } else {
      this.sortKey = col.key;
      this.sortDir = 'ascending';
    }
    this.announcement = `The table named “${this.caption}” is now sorted by ${col.label} in ${this.sortDir} order.`;
  }

  private renderHeader(col: DataTableColumn) {
    const sortable = col.sortable !== false;
    const align = col.numeric ? 'text-right' : nothing;
    if (!sortable) {
      return html`<th scope="col" class=${align}>${col.label}</th>`;
    }
    const active = this.sortKey === col.key;
    const nextDir: SortDirection = active && this.sortDir === 'ascending' ? 'descending' : 'ascending';
    return html`
      <th
        scope="col"
        class=${align}
        data-sortable
        aria-sort=${active ? this.sortDir : 'none'}
      >
        <button
          type="button"
          class="usa-table__header__button"
          title="Click to sort by ${col.label} in ${nextDir} order."
          @click=${() => this.sortBy(col)}
        >
          <span>${col.label}</span>
          <svg class="usa-icon" aria-hidden="true" focusable="false" role="img">
            <g class="descending" fill="transparent">
              <path d="M17 17L15.59 15.59L12.9999 18.17V2H10.9999V18.17L8.41 15.58L7 17L11.9999 22L17 17Z" />
            </g>
            <g class="ascending" fill="transparent">
              <path
                transform="rotate(180)"
                transform-origin="center"
                d="M17 17L15.59 15.59L12.9999 18.17V2H10.9999V18.17L8.41 15.58L7 17L11.9999 22L17 17Z"
              />
            </g>
            <g class="unsorted" fill="transparent">
              <polygon points="15.17 15 13 17.17 13 6.83 15.17 9 16.58 7.59 12 3 7.41 7.59 8.83 9 11 6.83 11 17.17 8.83 15 7.42 16.41 12 21 16.59 16.41 15.17 15" />
            </g>
          </svg>
        </button>
      </th>
    `;
  }

  render() {
    return html`
      <div class="usa-table-container--scrollable" tabindex="0">
        <table class="usa-table">
          ${this.caption ? html`<caption>${this.caption}</caption>` : nothing}
          <thead>
            <tr>${this.columns.map((col) => this.renderHeader(col))}</tr>
          </thead>
          <tbody>
            ${this.sortedRows.map(
              (row) => html`
                <tr>
                  ${this.columns.map((col) => {
                    const sorted = this.sortKey === col.key;
                    const cls = [col.numeric ? 'text-right' : '', sorted ? 'usa-table__cell--sorted' : '']
                      .filter(Boolean)
                      .join(' ');
                    return html`<td class=${cls || nothing}>${row[col.key] ?? ''}</td>`;
                  })}
                </tr>
              `,
            )}
          </tbody>
        </table>
        <div class="usa-sr-only usa-table__announcement-region" aria-live="polite">${this.announcement}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'data-table': DataTable;
  }
}
