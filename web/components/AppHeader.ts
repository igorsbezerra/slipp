import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import type { Router } from '../core/router.ts';
import { currentTheme, setTheme } from '../core/theme.ts';

const TABS = [
  { route: 'home', label: 'Início' },
  { route: 'sales', label: 'Vendas' },
  { route: 'analytics', label: 'Análises' },
  { route: 'customers', label: 'Clientes' },
  { route: 'products', label: 'Produtos' },
  { route: 'company', label: 'Empresa' },
];

/** Top bar with brand, tab navigation and the theme switch. */
export class AppHeader extends Component<{ router: Router }> {
  static override tagName = 'header';
  static override className = 'topbar';

  constructor(props: { router: Router }) {
    super(props);
    props.router.subscribe(() => {
      this.el.classList.remove('menu-open');
      this.render();
    });
    this.on('click', '.menu-toggle', (_event, button) => {
      const open = this.el.classList.toggle('menu-open');
      button.setAttribute('aria-expanded', String(open));
    });
    this.on('click', '.theme-switch', (_event, button) => {
      const dark = currentTheme() !== 'dark';
      setTheme(dark ? 'dark' : 'light');
      button.setAttribute('aria-checked', String(dark)); // no re-render, so focus stays on the switch
    });
  }

  override template() {
    const current = this.props.router.current;
    // A sale's details and its edit form belong to the Vendas tab.
    const active = current === 'sale' || current === 'edit-sale' ? 'sales' : current;
    return html`
      <button class="brand" data-go="home" aria-label="Ir para o início">
        <img src="logo.jpg" alt="Gran Detail — Excelência em cuidados" width="140" height="56">
      </button>
      <nav class="tabs" id="main-tabs" aria-label="Seções">
        ${TABS.map((t) => html`
          <button data-go="${t.route}" class="${t.route === active ? 'active' : ''}"
            ${t.route === active ? html`aria-current="page"` : ''}>${t.label}</button>`)}
      </nav>
      <button type="button" class="menu-toggle" aria-label="Menu" aria-controls="main-tabs"
        aria-expanded="false"><span></span><span></span><span></span></button>
      <button type="button" class="theme-switch" role="switch" aria-label="Tema escuro"
        aria-checked="${String(currentTheme() === 'dark')}">
        <span aria-hidden="true">☀</span><span class="track"></span><span aria-hidden="true">☾</span>
      </button>`;
  }
}
