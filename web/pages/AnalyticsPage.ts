import { Component } from '../core/Component.ts';
import { html, unwrap as unwrapHtml, type SafeHtml } from '../core/html.ts';
import { formatBRL, formatDate, plural, today } from '../core/format.ts';
import { showToast } from '../core/toast.ts';
import { analyticsApi } from '../services/api.ts';
import { Icon } from '../components/Icon.ts';
import { ColumnChart } from '../components/analytics/ColumnChart.ts';
import type {
  Analytics, CustomerTotal, PaymentMethodTotal, Period, ProductTotal, SalesSummary,
} from '../types.ts';

// ── Dates (YYYY-MM-DD, computed in UTC so no time zone shifts the day) ────────
const DAY_MS = 86_400_000;
const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const monthStart = (iso: string, offset = 0): string => {
  const d = new Date(Date.parse(`${iso.slice(0, 7)}-01T00:00:00Z`));
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
};
const asDate = (iso: string): Date => new Date(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00`);
const fmt = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat('pt-BR', options);
const longDay = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const shortDay = fmt({ day: '2-digit', month: '2-digit' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const shortMonth = fmt({ month: 'short', year: '2-digit' });

interface Preset {
  id: string;
  label: string;
  /** [from, to] for a given today (YYYY-MM-DD). */
  range: (today: string) => [string, string];
}

const PRESETS: Preset[] = [
  { id: '7d', label: '7 dias', range: (t) => [addDays(t, -6), t] },
  { id: '30d', label: '30 dias', range: (t) => [addDays(t, -29), t] },
  { id: '90d', label: '90 dias', range: (t) => [addDays(t, -89), t] },
  { id: 'month', label: 'Este mês', range: (t) => [monthStart(t), t] },
  { id: 'last-month', label: 'Mês passado', range: (t) => [monthStart(t, -1), addDays(monthStart(t), -1)] },
  { id: '12m', label: '12 meses', range: (t) => [monthStart(t, -11), t] },
  { id: 'year', label: 'Este ano', range: (t) => [`${t.slice(0, 4)}-01-01`, t] },
];
const DEFAULT_PRESET = 'month';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const compactBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
const formatTick = (cents: number): string => compactBRL.format(cents / 100);
const integer = new Intl.NumberFormat('pt-BR');
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const salesCount = (n: number): string => plural(n, 'venda', 'vendas');

/**
 * Sales analytics for a chosen period: KPIs compared with the previous period,
 * revenue over time, weekday pattern, payment methods and top products/customers.
 */
export class AnalyticsPage extends Component {
  static override tagName = 'section';
  static override className = 'page analytics';

  /** Selected preset id; null for a custom range. */
  private preset: string | null = DEFAULT_PRESET;
  private from: string;
  private to: string;
  /** Increases with every fetch, so a late answer for an older period is ignored. */
  private requestId = 0;
  private readonly timelineChart: ColumnChart;
  private readonly weekdayChart: ColumnChart;

  constructor() {
    super();
    [this.from, this.to] = presetRange(DEFAULT_PRESET);

    this.timelineChart = new ColumnChart({
      label: 'Faturamento ao longo do período', formatValue: formatBRL, formatTick,
      categoryHeading: 'Período', valueHeading: 'Faturamento', empty: 'Nenhuma venda no período.',
    });
    this.weekdayChart = new ColumnChart({
      label: 'Faturamento por dia da semana', formatValue: formatBRL, formatTick,
      categoryHeading: 'Dia da semana', valueHeading: 'Faturamento', empty: 'Nenhuma venda no período.',
    });
    this.children = { timeline: this.timelineChart, weekday: this.weekdayChart };
    this.render();

    this.on('click', '[data-preset]', (e, btn) => this.applyPreset(btn.dataset.preset ?? ''));
    this.on('change', '[name="from"], [name="to"]', () => this.applyCustomRange());
  }

  override template() {
    return html`
      <div class="section-header">
        <h1>Análises</h1>
      </div>

      <div class="filters" role="group" aria-label="Período">
        <div class="presets">
          ${PRESETS.map((p) => html`<button type="button" class="chip" data-preset="${p.id}">${p.label}</button>`)}
        </div>
        <div class="range">
          <label>De<input type="date" name="from"></label>
          <label>Até<input type="date" name="to"></label>
        </div>
      </div>
      <p class="hint period-note" data-period-note></p>

      <div class="analytics-body" data-body>
        <div class="stats kpis" data-kpis></div>

        <section class="card">
          <h2 data-timeline-title>Faturamento</h2>
          <div data-slot="timeline"></div>
        </section>

        <!-- Two independent columns: each card sits right under the previous one, whatever their heights. -->
        <div class="analytics-grid">
          <div class="analytics-col">
            <section class="card">
              <h2>Faturamento por dia da semana</h2>
              <div data-slot="weekday"></div>
            </section>
            <section class="card">
              <h2>Produtos mais vendidos</h2>
              <div data-products></div>
            </section>
          </div>
          <div class="analytics-col">
            <section class="card">
              <h2>Formas de pagamento</h2>
              <div data-payments></div>
            </section>
            <section class="card">
              <h2>Melhores clientes</h2>
              <div data-customers></div>
            </section>
          </div>
        </div>
      </div>`;
  }

  onShow(): void {
    this.load();
  }

  applyPreset(id: string): void {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    this.preset = id;
    [this.from, this.to] = preset.range(today());
    this.load();
  }

  private get fromInput(): HTMLInputElement {
    return this.$<HTMLInputElement>('[name="from"]');
  }

  private get toInput(): HTMLInputElement {
    return this.$<HTMLInputElement>('[name="to"]');
  }

  applyCustomRange(): void {
    const from = this.fromInput.value;
    const to = this.toInput.value;
    if (!from || !to) return;
    if (from > to) return showToast('A data inicial deve ser anterior ou igual à data final.', 'error');
    this.preset = null;
    this.from = from;
    this.to = to;
    this.load();
  }

  /** Fetches the period; the previous render stays (dimmed) until the new data arrives. */
  async load(): Promise<void> {
    this.syncFilters();
    const id = ++this.requestId;
    this.$('[data-body]').classList.add('loading');
    // Not disabled: another period can be picked while this one is loading.
    this.$$('[data-preset].active').forEach((btn) => btn.setAttribute('aria-busy', 'true'));
    try {
      const data = await analyticsApi.get(this.from, this.to);
      if (id !== this.requestId) return;
      this.update(data);
    } catch (err) {
      if (id === this.requestId) showToast((err as Error).message, 'error');
    } finally {
      if (id === this.requestId) {
        this.$('[data-body]').classList.remove('loading');
        this.$$('[data-preset]').forEach((btn) => btn.removeAttribute('aria-busy'));
      }
    }
  }

  syncFilters(): void {
    this.$$('[data-preset]').forEach((btn) => {
      const active = btn.dataset.preset === this.preset;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.removeAttribute('aria-busy');
    });
    this.fromInput.value = this.from;
    this.toInput.value = this.to;
  }

  update(data: Analytics): void {
    const { period, previous_period: prev } = data;
    const range = `${formatDate(period.from)} a ${formatDate(period.to)} (${plural(period.days, 'dia', 'dias')})`;
    this.$('[data-period-note]').textContent = `${range} · comparado com ${formatDate(prev.from)} a ${formatDate(prev.to)}`;

    this.$('[data-kpis]').innerHTML = this.kpisHtml(data.summary, data.previous_summary, prev);

    const daily = data.timeline.granularity === 'day';
    const timelineTitle = daily ? 'Faturamento por dia' : 'Faturamento por mês';
    this.$('[data-timeline-title]').textContent = timelineTitle;
    Object.assign(this.timelineChart.props, { label: timelineTitle, categoryHeading: daily ? 'Dia' : 'Mês' });
    this.timelineChart.setData(data.timeline.points.map((p) => ({
      label: shortLabel(p.key, daily),
      tooltip: daily ? longDay.format(asDate(p.key)) : capitalize(monthYear.format(asDate(p.key))),
      value: p.revenue_cents,
      count: p.sale_count,
      detail: salesCount(p.sale_count),
    })), { caption: range });

    // Monday first, as in a Brazilian week.
    const week = [...data.by_weekday.slice(1), data.by_weekday[0]];
    this.weekdayChart.setData(week.map((w) => ({
      label: WEEKDAYS[w.weekday].slice(0, 3),
      tooltip: WEEKDAYS[w.weekday],
      value: w.revenue_cents,
      count: w.sale_count,
      detail: salesCount(w.sale_count),
    })), { caption: range });

    this.$('[data-payments]').innerHTML = this.paymentsHtml(data.by_payment_method, data.summary.revenue_cents);
    this.$('[data-products]').innerHTML = this.productsHtml(data.top_products);
    this.$('[data-customers]').innerHTML = this.customersHtml(data.top_customers);
  }

  kpisHtml(now: SalesSummary, before: SalesSummary, prevPeriod: Period): string {
    const tiles: { label: string; key: keyof SalesSummary; format: (n: number) => string; hero?: boolean; about: string }[] = [
      { label: 'Faturamento', key: 'revenue_cents', format: formatBRL, hero: true,
        about: 'Soma do valor de todas as vendas do período.' },
      { label: 'Vendas', key: 'sale_count', format: integer.format,
        about: 'Quantidade de vendas registradas no período.' },
      { label: 'Ticket médio', key: 'average_ticket_cents', format: formatBRL,
        about: 'Valor médio por venda: faturamento dividido pelo número de vendas.' },
      { label: 'Itens vendidos', key: 'items_sold', format: integer.format,
        about: 'Soma das quantidades de todos os itens vendidos no período.' },
      { label: 'Clientes atendidos', key: 'customer_count', format: integer.format,
        about: 'Clientes diferentes que compraram no período.' },
    ];
    const prevRange = `${formatDate(prevPeriod.from)} a ${formatDate(prevPeriod.to)}`;
    return unwrapHtml(html`${tiles.map((t) => {
      const info = `${t.about}\nPeríodo anterior, ${prevRange}: ${t.format(before[t.key])}`;
      return html`
      <div class="card stat${t.hero ? ' hero' : ''}">
        <span class="stat-label">${t.label}${infoButton(t.label, info)}</span>
        <strong>${t.format(now[t.key])}</strong>
        ${delta(now[t.key], before[t.key])}
      </div>`;
    })}`);
  }

  paymentsHtml(rows: PaymentMethodTotal[], total: number): string {
    if (!rows.length) return emptyHtml();
    const max = rows[0].revenue_cents;
    return unwrapHtml(html`
      <div class="table-scroll"><table class="table compact ranked">
        <thead><tr><th>Forma</th><th class="num">Vendas</th><th class="num">Faturamento</th><th class="num">Part.</th></tr></thead>
        <tbody>${rows.map((r) => html`
          <tr>
            <td>${r.name}${bar(r.revenue_cents, max)}</td>
            <td class="num">${integer.format(r.sale_count)}</td>
            <td class="num">${formatBRL(r.revenue_cents)}</td>
            <td class="num">${percent.format(total ? r.revenue_cents / total : 0)}</td>
          </tr>`)}
        </tbody>
      </table></div>`);
  }

  productsHtml(rows: ProductTotal[]): string {
    if (!rows.length) return emptyHtml();
    const max = rows[0].revenue_cents;
    return unwrapHtml(html`
      <div class="table-scroll"><table class="table compact ranked">
        <thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num">Vendas</th><th class="num">Faturamento</th></tr></thead>
        <tbody>${rows.map((r) => html`
          <tr>
            <td>${r.name}${bar(r.revenue_cents, max)}</td>
            <td class="num">${integer.format(r.quantity)}</td>
            <td class="num">${integer.format(r.sale_count)}</td>
            <td class="num">${formatBRL(r.revenue_cents)}</td>
          </tr>`)}
        </tbody>
      </table></div>`);
  }

  customersHtml(rows: CustomerTotal[]): string {
    if (!rows.length) return emptyHtml();
    const max = rows[0].revenue_cents;
    return unwrapHtml(html`
      <div class="table-scroll"><table class="table compact ranked">
        <thead><tr><th>Cliente</th><th class="num">Vendas</th><th class="num">Ticket médio</th><th class="num">Faturamento</th></tr></thead>
        <tbody>${rows.map((r) => html`
          <tr>
            <td>${r.name}<span class="sub">Última compra em ${formatDate(r.last_sale_date)}</span>${bar(r.revenue_cents, max)}</td>
            <td class="num">${integer.format(r.sale_count)}</td>
            <td class="num">${formatBRL(r.average_ticket_cents)}</td>
            <td class="num">${formatBRL(r.revenue_cents)}</td>
          </tr>`)}
        </tbody>
      </table></div>`);
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Range of a preset, as of today. */
function presetRange(id: string): [string, string] {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Período desconhecido: ${id}`);
  return preset.range(today());
}

function shortLabel(key: string, daily: boolean): string {
  return daily ? shortDay.format(asDate(key)) : shortMonth.format(asDate(key)).replace('. de ', '/').replace('.', '');
}

/** Inline magnitude bar under a ranked row; decorative, the value is in its own column. */
const bar = (value: number, max: number): SafeHtml => html`
  <span class="rank-bar" aria-hidden="true"><span style="width: ${max ? Math.max(2, (value / max) * 100) : 0}%"></span></span>`;

const emptyHtml = (): string => unwrapHtml(html`<p class="chart-empty">Nenhuma venda no período.</p>`);

/** "i" button whose details show on hover/focus (see core/tooltip.js). */
const infoButton = (label: string, text: string): SafeHtml => html`
  <button type="button" class="info-btn" data-tooltip="${text}" aria-label="Sobre ${label}: ${text.replace('\n', ' ')}">${Icon('info')}</button>`;

/** Change vs the previous period: arrow + signed percentage, never color alone. Details live in the card's info button. */
function delta(cur: number, prev: number): SafeHtml {
  if (!prev && !cur) return html`<small class="delta flat">Sem vendas</small>`;
  if (!prev) return html`<small class="delta up">${Icon('arrowUp')}Novo</small>`;
  const change = (cur - prev) / prev;
  if (Math.abs(change) < 0.0005) return html`<small class="delta flat">= <span>igual ao anterior</span></small>`;
  const up = change > 0;
  return html`<small class="delta ${up ? 'up' : 'down'}">${Icon(up ? 'arrowUp' : 'arrowDown')}${up ? '+' : '−'}${percent.format(Math.abs(change))} <span>vs anterior</span></small>`;
}
