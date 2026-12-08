import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { ProductForm } from '../components/products/ProductForm.ts';
import { ProductTable } from '../components/products/ProductTable.ts';

/** Product catalog: form on top, list below. */
export class ProductsPage extends Component {
  static override tagName = 'section';
  static override className = 'page';

  constructor() {
    super();
    const form = new ProductForm();
    this.children = {
      form,
      table: new ProductTable({ onEdit: (product) => form.edit(product) }).render(),
    };
    this.render();
  }

  override template() {
    return html`
      <div class="section-header"><h1>Produtos</h1></div>
      <div class="column">
        <div data-slot="form"></div>
        <div data-slot="table"></div>
      </div>`;
  }
}
