import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import type { Router } from '../core/router.ts';

const TABS = [
  { route: 'home', label: 'Início' },
  { route: 'sales', label: 'Vendas' },
  { route: 'new-sale', label: 'Nova venda' },
  { route: 'analytics', label: 'Análises' },
  { route: 'customers', label: 'Clientes' },
  { route: 'products', label: 'Produtos' },
  { route: 'company', label: 'Empresa' },
];

/** Top bar with brand and tab navigation. */
export class AppHeader extends Component<{ router: Router }> {
  static override tagName = 'header';
  static override className = 'topbar';

  constructor(props: { router: Router }) {
    super(props);
    props.router.subscribe(() => this.render());
  }

  override template() {
    const current = this.props.router.current;
    // A sale's details and its edit form belong to the Vendas tab.
    const active = current === 'sale' || current === 'edit-sale' ? 'sales' : current;
    return html`
      <button class="brand" data-go="home" aria-label="Ir para o início">
        <span class="logo" aria-hidden="true">S</span>
        <span><strong>Slipp</strong><small>Emissão de recibos</small></span>
      </button>
      <nav class="tabs" aria-label="Seções">
        ${TABS.map((t) => html`
          <button data-go="${t.route}" class="${t.route === active ? 'active' : ''}"
            ${t.route === active ? html`aria-current="page"` : ''}>${t.label}</button>`)}
      </nav>`;
  }
}
