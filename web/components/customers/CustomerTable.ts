import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL, plural } from '../../core/format.ts';
import { showToast, showError } from '../../core/toast.ts';
import { store, actions } from '../../state/appStore.ts';
import { withLoading } from '../../core/loading.ts';
import type { CustomerSummary } from '../../types.ts';

export interface CustomerTableProps {
  onEdit: (customer: CustomerSummary) => void;
  onNewSale: (customer: CustomerSummary) => void;
  onShowSales: (customer: CustomerSummary) => void;
}

const normalize = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Customer list with search, purchase totals and shortcuts. */
export class CustomerTable extends Component<CustomerTableProps> {
  static override className = 'card no-pad';

  /** Normalized search term; empty shows everyone. */
  term = '';

  constructor(props: CustomerTableProps) {
    super(props);
    this.subscribe(store);

    /** Runs fn with the customer whose id is in the clicked button's data attribute. */
    const withCustomer = (key: string, fn: (c: CustomerSummary) => void) =>
      (e: MouseEvent, btn: HTMLElement) => {
        const customer = this.find(btn.dataset[key]);
        if (customer) fn(customer);
      };
    this.on('click', '[data-edit]', withCustomer('edit', props.onEdit));
    this.on('click', '[data-new-sale]', withCustomer('newSale', props.onNewSale));
    this.on('click', '[data-show-sales]', withCustomer('showSales', props.onShowSales));
    this.on<'click', HTMLButtonElement>('click', '[data-delete]', (e, btn) => {
      const customer = this.find(btn.dataset.delete);
      if (customer) void this.remove(customer, btn);
    });
  }

  find(id: string | undefined): CustomerSummary | undefined {
    return store.getState().customers.find((c) => c.id === Number(id));
  }

  /** Filters by name, CPF/CNPJ, phone or e-mail (ignores accents and case). */
  setFilter(term: string): void {
    this.term = normalize(term.trim());
    this.render();
  }

  visibleCustomers(): CustomerSummary[] {
    const { customers } = store.getState();
    if (!this.term) return customers;
    const digits = this.term.replace(/\D/g, '');
    return customers.filter((c) => normalize(`${c.name} ${c.email}`).includes(this.term)
      || (digits && `${c.document} ${c.phone}`.replace(/\D/g, '').includes(digits)));
  }

  async remove(customer: CustomerSummary, button: HTMLButtonElement): Promise<void> {
    if (!confirm(`Excluir o cliente "${customer.name}"? As vendas e recibos já emitidos não serão afetados.`)) return;
    await withLoading(button, async () => {
      try {
        await actions.deleteCustomer(customer.id);
        showToast('Cliente excluído.');
      } catch (err) { showError(err); }
    });
  }

  override template() {
    const customers = this.visibleCustomers();
    const hasAny = store.getState().customers.length > 0;
    const emptyText = hasAny ? 'Nenhum cliente encontrado para a busca.' : 'Nenhum cliente cadastrado.';

    return html`
      <table class="table">
        <thead><tr><th>Cliente</th><th>Contato</th><th class="num">Compras</th><th class="actions"></th></tr></thead>
        <tbody>${customers.map((c) => html`
          <tr>
            <td><strong>${c.name}</strong>${c.document ? html`<span class="sub">${c.document}</span>` : ''}</td>
            <td>${c.phone || c.email ? html`${c.phone}<span class="sub">${c.email}</span>` : html`<span class="sub">—</span>`}</td>
            <td class="num">
              <strong>${formatBRL(c.total_cents)}</strong>
              <span class="sub">${c.sale_count
                ? html`<button class="btn text small link" data-show-sales="${c.id}">${plural(c.sale_count, 'venda', 'vendas')}</button>`
                : 'nenhuma venda'}</span>
            </td>
            <td class="actions">
              <button class="btn secondary small" data-new-sale="${c.id}">Nova venda</button>
              <button class="btn text small" data-edit="${c.id}">Editar</button>
              <button class="btn danger small" data-delete="${c.id}">Excluir</button>
            </td>
          </tr>`)}
        </tbody>
      </table>
      ${customers.length ? '' : html`<p class="empty">${emptyText}</p>`}`;
  }
}
