import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { debounce } from '../core/debounce.ts';
import { CustomerForm } from '../components/customers/CustomerForm.ts';
import { CustomerTable, type CustomerTableProps } from '../components/customers/CustomerTable.ts';

type CustomersPageProps = Pick<CustomerTableProps, 'onNewSale' | 'onShowSales'>;

/** Customer register: form on top, searchable list below. */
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
    const search = debounce((term: string) => table.setFilter(term));
    this.on<'input', HTMLInputElement>('input', '[type="search"]', (e, input) => search(input.value));
  }

  override template() {
    return html`
      <div class="section-header"><h1>Clientes</h1></div>
      <div data-slot="form"></div>
      <div class="section-header list-header">
        <h2>Clientes cadastrados</h2>
        <div class="section-actions">
          <input type="search" placeholder="Buscar por nome, CPF/CNPJ, telefone…" aria-label="Buscar clientes">
        </div>
      </div>
      <div data-slot="table"></div>`;
  }
}
