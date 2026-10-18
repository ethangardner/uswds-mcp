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
 * Renders into light DOM so the global USWDS CSS applies. The mobile menu
 * toggle (open/close/overlay) is wired up by the USWDS JavaScript bundle
 * (uswds.min.js) through the `.usa-menu-btn`, `.usa-nav__close` and
 * `.usa-overlay` classes, so that script must be loaded on the page.
 */
@customElement('site-header')
export class SiteHeader extends LitElement {
  @property({ attribute: 'site-title' }) siteTitle = '';
  @property({ attribute: 'home-href' }) homeHref = '/';
  @property({ attribute: 'icon-path' }) iconPath = '/assets/img/usa-icons';
  @property({ type: Array }) navItems: NavItem[] = [];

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
              <img src="${this.iconPath}/close.svg" role="img" alt="Close" />
            </button>
            <ul class="usa-nav__primary usa-accordion">
              ${this.navItems.map(
                (item) => html`
                  <li class="usa-nav__primary-item">
                    <a
                      href=${item.href}
                      class=${item.current ? 'usa-nav-link usa-current' : 'usa-nav-link'}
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
