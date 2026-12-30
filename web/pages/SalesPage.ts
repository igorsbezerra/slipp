import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { debounce } from '../core/debounce.ts';
import { SalesTable } from '../components/sales/SalesTable.ts';
import { NewSalePage } from './NewSalePage.ts';
import type { Router } from '../core/router.ts';

/** Sales screen: the new sale form on top, all sales with search below. */
export class SalesPage extends Component<{ router: Router }> {
  static override tagName = 'section';
  static override className = 'page';

  private readonly form: NewSalePage;
  private readonly table = new SalesTable({ variant: 'full' }).render();

  constructor(props: { router: Router }) {
    super(props);
    this.form = new NewSalePage(props);
    this.children = { form: this.form, table: this.table };
    this.render();
    // Reads the field when it runs, so a pending search never undoes a later search(term).
    const applySearch = debounce(() => this.table.setFilter(this.$<HTMLInputElement>('[type="search"]').value));
    this.on('input', '[type="search"]', () => applySearch());
  }

  onShow(): void {
    this.form.onShow();
  }

  /** Preselects a customer in the form. */
  selectCustomer(id: number): void {
    this.form.selectCustomer(id);
  }

  /** Shows the sales filtered by a term (e.g. a customer's name), scrolling down to the list. */
  search(term: string): void {
    this.$<HTMLInputElement>('[type="search"]').value = term;
    this.table.setFilter(term);
    this.$('[data-list]').scrollIntoView();
  }

  override template() {
    return html`
      <div data-slot="form"></div>
      <div class="section-header list-header" data-list>
        <h2>Vendas registradas</h2>
        <div class="section-actions">
          <input type="search" placeholder="Buscar por cliente ou nº…" aria-label="Buscar vendas">
        </div>
      </div>
      <div data-slot="table"></div>`;
  }
}
