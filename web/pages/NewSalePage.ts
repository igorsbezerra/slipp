import { Component } from '../core/Component.ts';
import { html, unwrap } from '../core/html.ts';
import { today, isUuid } from '../core/format.ts';
import { showToast } from '../core/toast.ts';
import { store, actions } from '../state/appStore.ts';
import { SaleItemsEditor } from '../components/sales/SaleItemsEditor.ts';
import { SaleSummary } from '../components/sales/SaleSummary.ts';
import { Autocomplete } from '../components/Autocomplete.ts';
import { field } from '../core/forms.ts';
import type { Router } from '../core/router.ts';
import type { ItemRow } from '../components/sales/SaleItemsEditor.ts';
import type { Customer, CustomerSummary, Sale, SaleInput } from '../types.ts';

export interface NewSalePageProps {
  router: Router;
  /** Edit an existing sale (#edit-sale/<uuid>) instead of registering a new one. */
  editing?: boolean;
}

/** The customer fields the form shows. */
type PickedCustomer = Pick<Customer, 'id' | 'name' | 'document' | 'phone' | 'email' | 'address'>;

const DEFAULT_PAYMENT_METHOD = 'PIX';

/**
 * Sale form. Registers a new sale (top of the Vendas screen) or, with props.editing,
 * edits an existing one and therefore its receipt (route #edit-sale/<uuid>).
 */
export class NewSalePage extends Component<NewSalePageProps> {
  static override tagName = 'section';
  static override className = 'page';

  readonly editing: boolean;
  /** Sale being edited (edit mode only). */
  private sale: Sale | null = null;
  /** Id of the sale being loaded, so a late answer for another id is ignored. */
  private requestedId: string | undefined;
  private readonly customerPicker: Autocomplete;
  private readonly items: SaleItemsEditor;
  private readonly summary: SaleSummary;
  private readonly form: HTMLFormElement;

  constructor(props: NewSalePageProps) {
    super(props);
    this.editing = Boolean(props.editing);
    this.customerPicker = new Autocomplete({
      name: 'customer',
      placeholder: 'Digite o nome ou CPF/CNPJ…',
      getOptions: () => this.customerOptions(store.getState().customers).map((c) => ({
        value: c.id, label: c.name, hint: c.document, search: `${c.phone} ${c.email}`,
      })),
      onSelect: () => this.showCustomerDetails(),
    });
    this.items = new SaleItemsEditor({ onChange: () => this.recalculate() });
    this.summary = new SaleSummary({ submitLabel: this.editing ? 'Salvar alterações' : 'Salvar venda' }).render();
    this.children = { items: this.items, summary: this.summary };
    this.render();
    this.$('[data-customer-slot]').replaceWith(this.customerPicker.el);

    this.form = this.$<HTMLFormElement>('form');
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submit(); });
    this.on('click', '[data-cancel]', () => this.props.router.navigate(this.sale ? `sale/${this.sale.id}` : 'sales'));

    let lastMethods: string[] | undefined;
    let lastCustomers: CustomerSummary[] | undefined;
    store.subscribe(({ paymentMethods, customers }) => {
      if (paymentMethods !== lastMethods) this.fillPaymentMethods((lastMethods = paymentMethods));
      if (customers !== lastCustomers) this.fillCustomers((lastCustomers = customers));
      if (!this.el.hidden) this.items.refresh();
    });
  }

  override template() {
    const header = this.editing
      ? html`
        <button type="button" class="btn text small" data-cancel>← Voltar à venda</button>
        <div class="section-header"><h1 data-title>Editar venda</h1></div>
        <p class="empty" data-status hidden></p>`
      : html`<div class="section-header"><h1>Nova venda</h1></div>`;
    return html`
      ${header}
      <form novalidate>
        <div class="column">
          <fieldset class="card sale-card">
            <legend class="sr-only">Venda</legend>
            <div class="sale-head">
              <div class="customer-picker">
                <label>Cliente *<span data-customer-slot></span></label>
              </div>
              <label>Data *<input name="date" type="date" required></label>
              <label>Pagamento *<select name="payment_method" required></select></label>
              <dl class="customer-details" data-customer-details hidden></dl>
              <p class="empty" data-no-customers hidden>Cadastre um cliente antes de registrar uma venda.</p>
            </div>

            <div data-slot="items"></div>
            <div data-slot="summary"></div>
          </fieldset>
          ${this.editing ? html`<button type="button" class="btn secondary block" data-cancel>Cancelar</button>` : ''}
        </div>
      </form>`;
  }

  private get dateInput(): HTMLInputElement {
    return field(this.form, 'date');
  }

  private get paymentSelect(): HTMLSelectElement {
    return field<HTMLSelectElement>(this.form, 'payment_method');
  }

  onShow(id?: string): void {
    if (this.editing) {
      void this.loadSale(id);
      return;
    }
    if (!this.dateInput.value) this.dateInput.value = today();
    this.items.refresh();
  }

  /** Edit mode: fetches the sale and fills the form with it. */
  async loadSale(id: string | undefined): Promise<void> {
    const requested = (this.requestedId = id);
    this.sale = null;
    this.setStatus('Carregando venda…');
    if (!isUuid(requested)) return this.setStatus('Venda não encontrada.');
    try {
      const sale = await actions.getSale(requested);
      if (this.requestedId !== requested) return;
      if (sale.paid_at) return this.setStatus('Venda paga está encerrada. Reabra a venda para editá-la.');
      this.sale = sale;
      this.fillForm(sale);
      this.setStatus(null);
    } catch (err) {
      if (this.requestedId === requested) this.setStatus((err as Error).message || 'Venda não encontrada.');
    }
  }

  /** Shows a message in place of the form (edit mode), or the form when message is null. */
  setStatus(message: string | null): void {
    const status = this.$('[data-status]');
    status.hidden = message == null;
    status.textContent = message ?? '';
    this.form.hidden = message != null;
    this.$('[data-title]').textContent = this.sale ? `Editar venda nº ${this.sale.receipt_number}` : 'Editar venda';
  }

  fillForm(sale: Sale): void {
    this.form.reset();
    this.fillCustomers(store.getState().customers);
    this.customerPicker.value = sale.customer_id;
    this.dateInput.value = sale.date.slice(0, 10);
    this.paymentSelect.value = sale.payment_method;
    this.showCustomerDetails();
    this.items.setItems(sale.items);
  }

  /**
   * The edited sale's customer, as it was copied into the sale, when it is no longer an active customer.
   * Kept selectable so the sale can be edited without changing its customer.
   */
  savedCustomer(customers: PickedCustomer[]): PickedCustomer | null {
    const s = this.sale;
    if (!s || customers.some((c) => c.id === s.customer_id)) return null;
    return {
      id: s.customer_id, name: s.customer_name, document: s.customer_document,
      phone: s.customer_phone, email: s.customer_email, address: s.customer_address,
    };
  }

  customerOptions(customers: PickedCustomer[]): PickedCustomer[] {
    const saved = this.savedCustomer(customers);
    return saved ? [...customers, saved] : customers;
  }

  /** Refreshes the customer options, keeping the current selection when it still exists. */
  fillCustomers(customers: PickedCustomer[]): void {
    this.customerPicker.refresh();
    this.$('[data-no-customers]').hidden = this.customerOptions(customers).length > 0;
    this.showCustomerDetails();
  }

  /** Preselects a customer (used by the "Nova venda" shortcut on the customers page). */
  selectCustomer(id: number): void {
    this.customerPicker.value = id;
    this.showCustomerDetails();
  }

  selectedCustomer(): PickedCustomer | undefined {
    const id = Number(this.customerPicker.value);
    return this.customerOptions(store.getState().customers).find((c) => c.id === id);
  }

  showCustomerDetails(): void {
    const customer = this.selectedCustomer();
    const box = this.$('[data-customer-details]');
    const all: [string, string][] = customer ? [
      ['CPF/CNPJ', customer.document], ['Telefone', customer.phone],
      ['E-mail', customer.email], ['Endereço', customer.address],
    ] : [];
    const rows = all.filter(([, v]) => v);
    box.hidden = rows.length === 0;
    box.innerHTML = unwrap(html`${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}`);
  }

  /** PIX is the default option, also after form.reset(). */
  fillPaymentMethods(methods: string[]): void {
    const select = this.paymentSelect;
    const current = select.value;
    select.innerHTML = unwrap(html`${methods.map((m) => html`
      <option ${m === DEFAULT_PAYMENT_METHOD ? 'selected' : ''}>${m}</option>`)}`);
    if (methods.includes(current)) select.value = current;
  }

  recalculate(): void {
    // The items editor reports changes while it is being built, before the form exists.
    if (!this.form) return;
    this.summary.update({ total: this.items.subtotal() });
  }

  validate(items: ItemRow[]): string | null {
    if (!this.selectedCustomer()) return 'Selecione o cliente.';
    if (!this.dateInput.value) return 'Informe a data da venda.';
    if (!items.length) return 'Adicione pelo menos um item.';
    for (const [i, it] of items.entries()) {
      if (it.kind === 'product' && !it.product_id) return `Selecione o produto do item ${i + 1}.`;
      if (it.kind === 'service' && !it.description) return `Informe a descrição do item ${i + 1}.`;
      if (!Number.isInteger(it.quantity) || it.quantity < 1) return `Quantidade inválida no item ${i + 1}.`;
      if (Number.isNaN(it.price)) return `Valor unitário inválido no item ${i + 1}.`;
    }
    return null;
  }

  async submit(): Promise<void> {
    if (this.editing && !this.sale) return;
    const items = this.items.readItems();

    const error = this.validate(items);
    if (error) return showToast(error, 'error');

    const data: SaleInput = {
      customer_id: Number(this.customerPicker.value),
      date: this.dateInput.value,
      payment_method: this.paymentSelect.value,
      items: items.map((it) => ({
        ...(it.kind === 'service' ? { description: it.description } : { product_id: it.product_id }),
        quantity: it.quantity,
        unit_price_cents: it.price,
      })),
    };

    this.summary.setBusy(true);
    try {
      const sale = this.editing && this.sale
        ? await actions.updateSale(this.sale.id, data)
        : await actions.registerSale(data);
      showToast(this.editing ? `Venda nº ${sale.receipt_number} atualizada.` : `Venda nº ${sale.receipt_number} registrada.`);
      this.sale = null;
      this.form.reset();
      this.customerPicker.value = '';
      this.showCustomerDetails();
      this.items.clear();
      this.props.router.navigate(`sale/${sale.id}`);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      this.summary.setBusy(false);
    }
  }
}
