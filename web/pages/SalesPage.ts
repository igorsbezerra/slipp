import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { SalesTable } from '../components/sales/SalesTable.ts';

/** All sales with search. */
export class SalesPage extends Component {
  static override tagName = 'section';
  static override className = 'page';

  readonly table = new SalesTable({ variant: 'full' }).render();

  constructor() {
    super();
    this.children = { table: this.table };
    this.render();
    this.on<'input', HTMLInputElement>('input', '[type="search"]', (e, input) => this.table.setFilter(input.value));
  }

  /** Shows the sales filtered by a term (e.g. a customer's name). */
  search(term: string): void {
    this.$<HTMLInputElement>('[type="search"]').value = term;
    this.table.setFilter(term);
  }

  override template() {
    return html`
      <div class="section-header">
        <h1>Vendas</h1>
        <div class="section-actions">
          <input type="search" placeholder="Buscar por cliente ou nº…" aria-label="Buscar vendas">
          <button class="btn primary" data-go="new-sale">+ Nova venda</button>
        </div>
      </div>
      <div data-slot="table"></div>`;
  }
}
