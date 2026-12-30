import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL, plural, today } from '../../core/format.ts';
import { store } from '../../state/appStore.ts';
import type { TimelinePoint } from '../../types.ts';

const revenue = (points: TimelinePoint[]): number => points.reduce((acc, p) => acc + p.revenue_cents, 0);
const saleCount = (points: TimelinePoint[]): string => plural(points.reduce((acc, p) => acc + p.sale_count, 0), 'venda', 'vendas');

/** Summary figures: sales today, revenue this month, active products. */
export class StatCards extends Component {
  static override className = 'stats';

  constructor() {
    super();
    this.subscribe(store);
  }

  override template() {
    const { monthSales, products } = store.getState();
    const day = today();
    const todaySales = monthSales.filter((p) => p.key === day);

    const cards = [
      { label: 'Vendas hoje', value: formatBRL(revenue(todaySales)), note: saleCount(todaySales) },
      { label: 'Faturado no mês', value: formatBRL(revenue(monthSales)), note: saleCount(monthSales) },
      { label: 'Produtos ativos', value: products.length, note: 'no catálogo' },
    ];
    return cards.map((c) => html`
      <div class="card stat"><span>${c.label}</span><strong>${c.value}</strong><small>${c.note}</small></div>`);
  }
}
