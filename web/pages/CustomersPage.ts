import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { CustomerForm } from '../components/customers/CustomerForm.ts';
import { CustomerTable, type CustomerTableProps } from '../components/customers/CustomerTable.ts';

type CustomersPageProps = Pick<CustomerTableProps, 'onNewSale' | 'onShowSales'>;

/** Customer register: form on the left, searchable list on the right. */
export class CustomersPage extends Component<CustomersPageProps> {
  static override tagName = 'section';
  static override className = 'page';

  constructor(props: CustomersPageProps) {
    super(props);
    const form = new CustomerForm();
    const table = new CustomerTable({
      onEdit: (customer) => form.edit(customer),
      onNewSale: props.onNewSale,
      onShowSales: props.onShowSales,
    }).render();
    this.children = { form, table };
    this.render();
    this.on<'input', HTMLInputElement>('input', '[type="search"]', (e, input) => table.setFilter(input.value));
  }

  override template() {
    return html`
      <div class="section-header">
        <h1>Clientes</h1>
        <div class="section-actions">
          <input type="search" placeholder="Buscar por nome, CPF/CNPJ, telefone…" aria-label="Buscar clientes">
        </div>
      </div>
      <div class="products-grid">
        <div data-slot="form"></div>
        <div data-slot="table"></div>
      </div>`;
  }
}
