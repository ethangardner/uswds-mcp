import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export interface NavItem {
  label: string;
  href: string;
  current?: boolean;
}

/**
 * USWDS basic header with a mobile menu.
 *
 * Renders into the light DOM so the global USWDS CSS applies. The USWDS
 * JavaScript bundle (uswds.min.js) provides the mobile menu behavior; it
 * binds on DOM ready, so load it after this component has rendered, or
 * call `uswds.header.on(this)` after the first update.
 */
@customElement('site-header')
export class SiteHeader extends LitElement {
  @property({ type: String, attribute: 'site-title' }) siteTitle = '';
  @property({ type: Array }) navItems: NavItem[] = [];
  @property({ type: String }) homeHref = '/';
  /** Path to the USWDS close icon used in the mobile menu. */
  @property({ type: String }) closeIconSrc = '/assets/img/usa-icons/close.svg';

  protected createRenderRoot() {
    return this;
  }

  render() {
    return html`
      <div class="usa-overlay"></div>
      <header class="usa-header usa-header--basic">
        <div class="usa-nav-container">
          <div class="usa-navbar">
            <div class="usa-logo">
              <em class="usa-logo__text">
                <a href=${this.homeHref} title=${this.siteTitle}>${this.siteTitle}</a>
              </em>
            </div>
            <button type="button" class="usa-menu-btn">Menu</button>
          </div>
          <nav aria-label="Primary navigation" class="usa-nav">
            <button type="button" class="usa-nav__close">
              <img src=${this.closeIconSrc} role="img" alt="Close" />
            </button>
            <ul class="usa-nav__primary usa-accordion">
              ${this.navItems.map(
                (item) => html`
                  <li class="usa-nav__primary-item">
                    <a
                      href=${item.href}
                      class="usa-nav-link ${item.current ? 'usa-current' : ''}"
                      aria-current=${item.current ? 'page' : nothing}
                    >
                      <span>${item.label}</span>
                    </a>
                  </li>
                `,
              )}
            </ul>
          </nav>
        </div>
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'site-header': SiteHeader;
  }
}
