import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { formatBRL, formatDate, plural, isUuid } from '../core/format.ts';
import { showToast, showError } from '../core/toast.ts';
import { saleApi } from '../services/api.ts';
import { Icon } from '../components/Icon.ts';
import { actions } from '../state/appStore.ts';
import { withLoading } from '../core/loading.ts';
import type { Router } from '../core/router.ts';
import type { Sale } from '../types.ts';

type DetailState =
  | { status: 'loading' }
  | { status: 'missing'; message?: string }
  | { status: 'ready'; sale: Sale };

/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) -> local "dd/mm/aaaa hh:mm". */
const formatTimestamp = (ts: string): string => new Date(`${ts.replace(' ', 'T')}Z`).toLocaleString('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** Full details of one sale, with receipt download and edit. Route: #sale/<uuid>. */
export class SaleDetailPage extends Component<{ router: Router }> {
  static override tagName = 'section';
  static override className = 'page';

  private state: DetailState = { status: 'loading' };
  /** Id of the sale being loaded, so a late answer for another id is ignored. */
  private requestedId: string | undefined;

  constructor(props: { router: Router }) {
    super(props);
    this.render();

    this.on<'click', HTMLButtonElement>('click', '[data-download]', (e, btn) => {
      if (this.state.status !== 'ready') return;
      const { id } = this.state.sale;
      void withLoading(btn, () => saleApi.downloadReceipt(id).catch(showError));
    });
    this.on<'click', HTMLButtonElement>('click', '[data-paid]', (e, btn) => void this.setPaid(btn));
    this.on<'click', HTMLButtonElement>('click', '[data-delete]', (e, btn) => void this.deleteSale(btn));
  }

  async onShow(id?: string): Promise<void> {
    const requested = (this.requestedId = id);
    this.setState({ status: 'loading' });
    if (!isUuid(requested)) return this.setState({ status: 'missing' });
    try {
      const sale = await actions.getSale(requested);
      if (this.requestedId === requested) this.setState({ status: 'ready', sale });
    } catch (err) {
      if (this.requestedId === requested) this.setState({ status: 'missing', message: (err as Error).message });
    }
  }

  setState(state: DetailState): void {
    this.state = state;
    this.render();
  }

  /** data-paid="true" closes the sale as paid; "false" reopens it. */
  async setPaid(button: HTMLButtonElement): Promise<void> {
    if (this.state.status !== 'ready') return;
    const { id } = this.state.sale;
    const paid = button.dataset.paid === 'true';
    await withLoading(button, async () => {
      try {
        const sale = await actions.setSalePaid(id, paid);
        if (this.requestedId === id) this.setState({ status: 'ready', sale });
        showToast(paid ? `Venda nº ${sale.receipt_number} paga e encerrada com sucesso.` : `Venda nº ${sale.receipt_number} reaberta.`);
      } catch (err) { showError(err); }
    });
  }

  async deleteSale(button: HTMLButtonElement): Promise<void> {
    if (this.state.status !== 'ready') return;
    const { id, receipt_number: number } = this.state.sale;
    if (!confirm(`Excluir a venda nº ${number}? Essa ação não pode ser desfeita.`)) return;
    await withLoading(button, async () => {
      try {
        await actions.deleteSale(id);
        showToast('Venda excluída.');
        this.props.router.navigate('sales');
      } catch (err) { showError(err); }
    });
  }

  override template() {
    const state = this.state;
    const back = html`<button class="btn text small" data-go="sales">← Vendas</button>`;

    if (state.status === 'loading') return html`${back}<p class="empty">Carregando venda…</p>`;
    if (state.status === 'missing') {
      return html`${back}<div class="card"><p class="empty">${state.message || 'Venda não encontrada.'}</p></div>`;
    }

    const { sale } = state;
    const customer = ([
      ['Nome', sale.customer_name], ['CPF/CNPJ', sale.customer_document], ['Telefone', sale.customer_phone],
      ['E-mail', sale.customer_email], ['Endereço', sale.customer_address],
    ] as [string, string][]).filter(([, v]) => v);

    return html`
      ${back}
      <div class="section-header">
        <h1>Venda nº ${sale.receipt_number} <span class="badge">${formatBRL(sale.total_cents)}</span>${sale.paid_at ? html` <span class="badge paid">✓ Pago</span>` : ''}</h1>
        <div class="section-actions">
          <button class="btn primary icon-only" data-download data-tooltip="Download" aria-label="Baixar recibo (PDF)">${Icon('download')}</button>
          <a class="btn secondary icon-only" href="${saleApi.receiptUrl(sale.id, { inline: true })}" target="_blank" rel="noopener"
            data-tooltip="Visualizar" aria-label="Visualizar recibo">${Icon('eye')}</a>
          ${sale.paid_at ? '' : html`<button class="btn secondary icon-only" data-go="edit-sale/${sale.id}" data-tooltip="Editar" aria-label="Editar recibo">${Icon('pencil')}</button>`}
        </div>
      </div>

      <div class="sale-grid">
        <div class="column">
          <section class="card">
            <h2>Cliente</h2>
            <dl class="info-list">${customer.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
          </section>

          <section class="card no-pad">
            <table class="table">
              <thead><tr><th>Item</th><th class="num">Qtd.</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>
              <tbody>${sale.items.map((i) => html`
                <tr>
                  <td>${i.description}</td>
                  <td class="num">${i.quantity}</td>
                  <td class="num">${formatBRL(i.unit_price_cents)}</td>
                  <td class="num">${formatBRL(i.subtotal_cents)}</td>
                </tr>`)}
              </tbody>
            </table>
          </section>

          ${sale.notes ? html`<section class="card"><h2>Observações</h2><p class="notes">${sale.notes}</p></section>` : ''}
        </div>

        <div class="column sidebar">
          <section class="card">
            <dl class="sale-meta">
              <div><dt>Data da venda</dt><dd>${formatDate(sale.date)}</dd></div>
              <div><dt>Forma de pagamento</dt><dd>${sale.payment_method}</dd></div>
              <div><dt>Itens</dt><dd>${plural(sale.items.length, 'item', 'itens')}</dd></div>
              <div><dt>Registrada em</dt><dd>${formatTimestamp(sale.created_at)}</dd></div>
              ${sale.paid_at ? html`<div><dt>Paga em</dt><dd>${formatTimestamp(sale.paid_at)}</dd></div>` : ''}
              ${sale.updated_at ? html`<div><dt>Editada em</dt><dd>${formatTimestamp(sale.updated_at)}</dd></div>` : ''}
            </dl>
          </section>
          <section class="card summary">
            ${sale.discount_cents ? html`
            <div><span>Subtotal</span><span>${formatBRL(sale.subtotal_cents)}</span></div>
            <div><span>Desconto</span><span>- ${formatBRL(sale.discount_cents)}</span></div>` : ''}
            <div class="total"><span>Total</span><span>${formatBRL(sale.total_cents)}</span></div>
            ${sale.paid_at ? '' : html`<button class="btn primary block" data-paid="true">Marcar como pago</button>`}
            <button class="btn secondary block" data-go="sales">+ Nova venda</button>
            ${sale.paid_at
              ? html`<button class="btn text block" data-paid="false">Reabrir venda</button>`
              : html`<button class="btn danger block" data-delete>Excluir venda</button>`}
          </section>
        </div>
      </div>`;
  }
}
