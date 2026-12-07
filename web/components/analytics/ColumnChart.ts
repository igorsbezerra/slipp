import { html, unwrap } from '../../core/html.ts';
import { Icon } from '../Icon.ts';
import { openModal } from '../Modal.ts';

const HEIGHT = 240;
const PAD = { top: 22, right: 8, bottom: 28, left: 64 };
const MAX_BAR = 24;
const RADIUS = 4;
const TICK_COUNT = 4;

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const percentOf = (value: number, total: number): string => percent.format(total ? value / total : 0);

/** Rounds a step up to 1, 2, 2.5 or 5 × 10ⁿ so ticks land on clean numbers. */
function niceStep(max: number, count: number): number {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  // 10 × mag is always ≥ raw, so the fallback never applies; it only satisfies the type.
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
}

/** Column whose top corners are rounded and whose baseline stays square. */
function columnPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(RADIUS, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export interface ColumnChartProps {
  /** Accessible name of the chart and title of its table modal. */
  label: string;
  /** Tooltip, cap label and table. */
  formatValue: (value: number) => string;
  /** Y axis. */
  formatTick: (value: number) => string;
  /** Table view column titles. */
  categoryHeading: string;
  valueHeading: string;
  /** Message when every value is zero. */
  empty?: string;
}

export interface ChartPoint {
  /** Axis label (short). */
  label: string;
  /** Full name, in the tooltip and the table. */
  tooltip: string;
  value: number;
  /** Number of sales, in the table. */
  count?: number;
  /** Extra line in the tooltip (e.g. "3 vendas"). */
  detail?: string;
}

/**
 * Single-series column chart in SVG, sized to its container.
 * Hover or keyboard focus on a column shows its tooltip; "Ver tabela" opens every value in a modal.
 */
export class ColumnChart {
  readonly props: ColumnChartProps;
  readonly el: HTMLDivElement;
  private readonly plot: HTMLDivElement;
  private readonly tooltip: HTMLDivElement;
  private points: ChartPoint[] = [];
  /** Describes the data (e.g. the period) in the modal's subtitle. */
  private caption = '';
  /** Plot width in px, measured from the container. */
  private width = 0;

  constructor(props: ColumnChartProps) {
    this.props = props;
    this.el = document.createElement('div');
    this.el.className = 'chart';
    this.el.innerHTML = unwrap(html`
      <div class="chart-plot"></div>
      <div class="chart-tooltip" role="status" hidden><strong></strong><span></span><small></small></div>
      <button type="button" class="btn text small chart-table-btn" data-table>${Icon('table')}Ver tabela</button>`);
    this.plot = this.el.querySelector<HTMLDivElement>('.chart-plot')!;
    this.tooltip = this.el.querySelector<HTMLDivElement>('.chart-tooltip')!;
    this.tableButton.addEventListener('click', () => this.openTable());

    const show = (e: Event) => {
      const hit = (e.target as Element | null)?.closest<SVGElement>('[data-index]');
      if (hit) this.showTooltip(Number(hit.dataset.index));
    };
    this.plot.addEventListener('pointerover', show);
    this.plot.addEventListener('focusin', show);
    this.plot.addEventListener('pointerleave', () => this.hideTooltip());
    this.plot.addEventListener('focusout', () => this.hideTooltip());

    new ResizeObserver(() => {
      const width = Math.floor(this.plot.clientWidth);
      if (width && width !== this.width) {
        this.width = width;
        this.draw();
      }
    }).observe(this.plot);
  }

  private get tableButton(): HTMLButtonElement {
    return this.el.querySelector<HTMLButtonElement>('[data-table]')!;
  }

  setData(points: ChartPoint[], { caption = '' }: { caption?: string } = {}): void {
    this.points = points;
    this.caption = caption;
    this.tableButton.hidden = !points.some((p) => p.value > 0);
    this.draw();
  }

  private draw(): void {
    const { points, width } = this;
    if (!width) return;
    const max = Math.max(0, ...points.map((p) => p.value));
    if (!points.length || max === 0) {
      this.plot.innerHTML = unwrap(html`<p class="chart-empty">${this.props.empty ?? 'Sem dados no período.'}</p>`);
      return;
    }

    const plotW = width - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const step = niceStep(max, TICK_COUNT);
    const top = Math.ceil(max / step) * step;
    const y = (v: number): number => PAD.top + plotH - (v / top) * plotH;
    const band = plotW / points.length;
    const barW = Math.max(1, Math.min(MAX_BAR, band * 0.7, band - 2)); // ≥ 2px of air between columns
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
    const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 56))));
    const peak = points.findIndex((p) => p.value === max); // the one value labelled on its cap

    this.plot.innerHTML = unwrap(html`
      <svg width="${width}" height="${HEIGHT}" role="img" aria-label="${this.props.label}">
        <g class="chart-grid">
          ${ticks.map((t) => html`
            <line x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(t)}" y2="${y(t)}"></line>
            <text x="${PAD.left - 8}" y="${y(t)}" dy="0.32em" text-anchor="end">${this.props.formatTick(t)}</text>`)}
        </g>
        <g class="chart-x">
          ${points.map((p, i) => (i % labelEvery === 0 ? html`
            <text x="${PAD.left + band * i + band / 2}" y="${HEIGHT - 8}" text-anchor="middle">${p.label}</text>` : ''))}
        </g>
        <g class="chart-bars">
          ${points.map((p, i) => {
            const h = Math.max(0, PAD.top + plotH - y(p.value));
            const x = PAD.left + band * i + (band - barW) / 2;
            return h > 0 ? html`<path data-bar="${i}" d="${columnPath(x, y(p.value), barW, h)}"></path>` : '';
          })}
        </g>
        <text class="chart-cap" x="${PAD.left + band * peak + band / 2}" y="${y(max) - 6}"
          text-anchor="${peak === 0 ? 'start' : peak === points.length - 1 ? 'end' : 'middle'}">${this.props.formatValue(max)}</text>
        <g class="chart-hits">
          ${points.map((p, i) => html`
            <rect data-index="${i}" x="${PAD.left + band * i}" y="${PAD.top}" width="${band}" height="${plotH}"
              tabindex="0" aria-label="${p.tooltip}: ${this.props.formatValue(p.value)}${p.detail ? `, ${p.detail}` : ''}"></rect>`)}
        </g>
      </svg>`);
  }

  /** Every value of the chart in a modal table, with totals. */
  private openTable(): void {
    const { points, props } = this;
    const total = points.reduce((acc, p) => acc + p.value, 0);
    const count = points.reduce((acc, p) => acc + (p.count ?? 0), 0);
    openModal({
      title: props.label,
      subtitle: this.caption,
      body: html`
        <div class="table-scroll">
          <table class="table compact">
            <thead><tr><th>${props.categoryHeading}</th><th class="num">Vendas</th><th class="num">${props.valueHeading}</th><th class="num">Part.</th></tr></thead>
            <tbody>${points.map((p) => html`
              <tr class="${p.value ? '' : 'zero'}">
                <td>${p.tooltip}</td>
                <td class="num">${p.count ?? ''}</td>
                <td class="num">${props.formatValue(p.value)}</td>
                <td class="num">${percentOf(p.value, total)}</td>
              </tr>`)}
            </tbody>
            <tfoot><tr><th>Total</th><th class="num">${count}</th><th class="num">${props.formatValue(total)}</th><th class="num">100%</th></tr></tfoot>
          </table>
        </div>`,
    });
  }

  private showTooltip(index: number): void {
    const point = this.points[index];
    if (!point) return;
    this.plot.querySelectorAll<SVGPathElement>('[data-bar]')
      .forEach((bar) => bar.classList.toggle('active', Number(bar.dataset.bar) === index));
    const [value, label, detail] = this.tooltip.children;
    value.textContent = this.props.formatValue(point.value);
    label.textContent = point.tooltip;
    detail.textContent = point.detail ?? '';
    this.tooltip.hidden = false;

    // Centered over the column, kept inside the chart.
    const hit = this.plot.querySelector(`[data-index="${index}"]`);
    if (!hit) return;
    const centerX = Number(hit.getAttribute('x')) + Number(hit.getAttribute('width')) / 2;
    const tipW = this.tooltip.offsetWidth;
    const left = Math.min(Math.max(0, centerX - tipW / 2), this.width - tipW);
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = '0px';
  }

  private hideTooltip(): void {
    this.tooltip.hidden = true;
    this.plot.querySelectorAll('[data-bar].active').forEach((bar) => bar.classList.remove('active'));
  }
}
