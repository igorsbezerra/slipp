import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL, plural, today } from '../../core/format.ts';
import { store } from '../../state/appStore.ts';
import type { SaleListing } from '../../types.ts';

const sumTotals = (sales: SaleListing[]): number => sales.reduce((acc, s) => acc + s.total_cents, 0);

/** Summary figures: sales today, revenue this month, active products. */
export class StatCards extends Component {
  static override className = 'stats';

  constructor() {
    super();
    this.subscribe(store);
  }

  override template() {
    const { sales, products } = store.getState();
    const day = today();
    const month = day.slice(0, 7);
    const todaySales = sales.filter((s) => s.date === day);
    const monthSales = sales.filter((s) => s.date.startsWith(month));

    const cards = [
      { label: 'Vendas hoje', value: formatBRL(sumTotals(todaySales)), note: plural(todaySales.length, 'venda', 'vendas') },
      { label: 'Faturado no mês', value: formatBRL(sumTotals(monthSales)), note: plural(monthSales.length, 'venda', 'vendas') },
      { label: 'Produtos ativos', value: products.length, note: 'no catálogo' },
    ];
    return cards.map((c) => html`
      <div class="card stat"><span>${c.label}</span><strong>${c.value}</strong><small>${c.note}</small></div>`);
  }
}
