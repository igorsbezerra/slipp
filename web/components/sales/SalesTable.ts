import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL, formatDate, plural } from '../../core/format.ts';
import { showToast, showError } from '../../core/toast.ts';
import { saleApi } from '../../services/api.ts';
import { Icon } from '../Icon.ts';
import { store, actions } from '../../state/appStore.ts';
import { withLoading } from '../../core/loading.ts';
import type { SaleListing } from '../../types.ts';

export interface SalesTableProps {
  /** full: every column, mark as paid, preview and delete. compact: customer, total and download (home page). */
  variant?: 'full' | 'compact';
  limit?: number;
}

/** Sales list with receipt actions. */
export class SalesTable extends Component<SalesTableProps> {
  static override className = 'card no-pad';

  /** Lowercase search term; empty shows every sale. */
  term = '';

  constructor(props: SalesTableProps = {}) {
    super(props);
    this.subscribe(store);

    this.on<'click', HTMLButtonElement>('click', '[data-download]', (e, btn) => void withLoading(btn,
      () => saleApi.downloadReceipt(btn.dataset.download ?? '').catch(showError)));
    this.on<'click', HTMLButtonElement>('click', '[data-pay]', (e, btn) => void this.markPaid(btn.dataset.pay ?? '', btn));
    this.on<'click', HTMLButtonElement>('click', '[data-delete]', (e, btn) => void this.deleteSale(btn.dataset.delete ?? '', btn));
  }

  /** Filters by customer name or receipt number. */
  setFilter(term: string): void {
    this.term = term.trim().toLowerCase();
    this.render();
  }

  visibleSales(): SaleListing[] {
    const { sales } = store.getState();
    const filtered = sales.filter((s) => !this.term
      || s.customer_name.toLowerCase().includes(this.term)
      || s.receipt_number.includes(this.term));
    return this.props.limit ? filtered.slice(0, this.props.limit) : filtered;
  }

  /** Closes the sale as paid; it can be reopened on its details page. */
  async markPaid(id: string, button: HTMLButtonElement): Promise<void> {
    await withLoading(button, async () => {
      try {
        const sale = await actions.setSalePaid(id, true);
        showToast(`Venda nº ${sale.receipt_number} paga e encerrada com sucesso.`);
      } catch (err) { showError(err); }
    });
  }

  async deleteSale(id: string, button: HTMLButtonElement): Promise<void> {
    const sale = store.getState().sales.find((s) => s.id === id);
    if (!sale || !confirm(`Excluir a venda nº ${sale.receipt_number}? Essa ação não pode ser desfeita.`)) return;
    await withLoading(button, async () => {
      try {
        await actions.deleteSale(id);
        showToast('Venda excluída.');
      } catch (err) { showError(err); }
    });
  }

  override template() {
    const compact = this.props.variant === 'compact';
    const sales = this.visibleSales();
    const hasAny = store.getState().sales.length > 0;
    const emptyText = hasAny ? 'Nenhuma venda encontrada para a busca.' : 'Nenhuma venda registrada ainda.';

    return html`
      <table class="table">
        ${compact ? '' : html`
          <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Pagamento</th><th class="num">Total</th><th class="actions">Recibo</th></tr></thead>`}
        <tbody>${sales.map((s) => (compact ? this.compactRow(s) : this.fullRow(s)))}</tbody>
      </table>
      ${sales.length ? '' : html`<p class="empty">${emptyText}</p>`}`;
  }

  compactRow(s: SaleListing) {
    return html`
      <tr>
        <td class="number">${s.receipt_number}</td>
        <td><button class="link-plain" data-go="sale/${s.id}"><strong>${s.customer_name}</strong></button><span class="sub">${formatDate(s.date)} · ${s.payment_method}${s.paid_at ? html` <span class="badge paid">✓ Pago</span>` : ''}</span></td>
        <td class="num"><strong>${formatBRL(s.total_cents)}</strong></td>
        <td class="actions"><button class="btn secondary small icon-only" data-download="${s.id}"
          data-tooltip="Download" aria-label="Baixar recibo nº ${s.receipt_number} (PDF)">${Icon('download')}</button></td>
      </tr>`;
  }

  fullRow(s: SaleListing) {
    return html`
      <tr>
        <td class="number">${s.receipt_number}</td>
        <td>${formatDate(s.date)}</td>
        <td><button class="link-plain" data-go="sale/${s.id}"><strong>${s.customer_name}</strong></button><span class="sub">${plural(s.item_count, 'item', 'itens')}</span></td>
        <td>${s.payment_method}</td>
        <td class="num"><strong>${formatBRL(s.total_cents)}</strong></td>
        <td class="actions">
          ${s.paid_at ? html`<span class="badge paid">✓ Pago</span>` : html`<button class="btn secondary small icon-only" data-pay="${s.id}"
            data-tooltip="Marcar como pago" aria-label="Marcar venda nº ${s.receipt_number} como paga">${Icon('check')}</button>`}
          <button class="btn secondary small icon-only" data-go="sale/${s.id}"
            data-tooltip="Detalhes" aria-label="Detalhes da venda nº ${s.receipt_number}">${Icon('info')}</button>
          <button class="btn primary small icon-only" data-download="${s.id}"
            data-tooltip="Download" aria-label="Baixar recibo nº ${s.receipt_number} (PDF)">${Icon('download')}</button>
          <a class="btn text small icon-only" href="${saleApi.receiptUrl(s.id, { inline: true })}" target="_blank" rel="noopener"
            data-tooltip="Visualizar" aria-label="Visualizar recibo nº ${s.receipt_number}">${Icon('eye')}</a>
          ${s.paid_at ? '' : html`<button class="btn danger small" data-delete="${s.id}" aria-label="Excluir venda ${s.receipt_number}">Excluir</button>`}
        </td>
      </tr>`;
  }
}
