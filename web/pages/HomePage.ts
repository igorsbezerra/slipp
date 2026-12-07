import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { store } from '../state/appStore.ts';
import { SetupChecklist } from '../components/home/SetupChecklist.ts';
import { QuickAccess } from '../components/home/QuickAccess.ts';
import { StatCards } from '../components/home/StatCards.ts';
import { SalesTable } from '../components/sales/SalesTable.ts';

/** Landing page: greeting, first steps, quick access, stats and recent sales. */
export class HomePage extends Component {
  static override tagName = 'section';
  static override className = 'page';

  constructor() {
    super();
    this.children = {
      setup: new SetupChecklist().render(),
      quickAccess: new QuickAccess().render(),
      stats: new StatCards().render(),
      recentSales: new SalesTable({ variant: 'compact', limit: 5 }).render(),
    };
    this.subscribe(store);
  }

  override template() {
    const { company } = store.getState();
    return html`
      <div class="home-hero">
        <h1>${company.name ? `Olá, ${company.name}` : 'Bem-vindo ao Slipp'}</h1>
        <p>Registre vendas e emita recibos em PDF em poucos cliques.</p>
      </div>
      <div data-slot="setup"></div>
      <h2 class="home-label">Acesso rápido</h2>
      <div data-slot="quickAccess"></div>
      <div data-slot="stats"></div>
      <div class="section-header">
        <h2 class="home-label">Últimas vendas</h2>
        <button class="btn text small" data-go="sales">Ver todas →</button>
      </div>
      <div data-slot="recentSales"></div>`;
  }
}
