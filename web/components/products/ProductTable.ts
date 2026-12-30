import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL } from '../../core/format.ts';
import { showToast, showError } from '../../core/toast.ts';
import { store, actions } from '../../state/appStore.ts';
import { withLoading } from '../../core/loading.ts';
import { Pagination, bindPagination } from '../Pagination.ts';
import type { Product } from '../../types.ts';

/** Product catalog list. */
export class ProductTable extends Component<{ onEdit: (product: Product) => void }> {
  static override className = 'card no-pad';

  constructor(props: { onEdit: (product: Product) => void }) {
    super(props);
    this.subscribe(store);
    bindPagination(this, (page) => actions.loadProductsPage({ page }));

    this.on('click', '[data-edit]', (e, btn) => {
      const product = this.find(btn.dataset.edit);
      if (product) props.onEdit(product);
    });
    this.on<'click', HTMLButtonElement>('click', '[data-delete]', (e, btn) => {
      const product = this.find(btn.dataset.delete);
      if (product) void this.remove(product, btn);
    });
  }

  find(id: string | undefined): Product | undefined {
    return store.getState().productsPage.items.find((p) => p.id === Number(id));
  }

  async remove(product: Product, button: HTMLButtonElement): Promise<void> {
    if (!confirm(`Excluir o produto "${product.name}"? As vendas já registradas não serão afetadas.`)) return;
    await withLoading(button, async () => {
      try {
        await actions.deleteProduct(product.id);
        showToast('Produto excluído.');
      } catch (err) { showError(err); }
    });
  }

  override template() {
    const { productsPage } = store.getState();
    const products = productsPage.items;
    return html`
      <table class="table">
        <thead><tr><th>Produto</th><th class="num">Preço</th><th class="actions"></th></tr></thead>
        <tbody>${products.map((p) => html`
          <tr>
            <td><strong>${p.name}</strong>${p.description ? html`<span class="sub">${p.description}</span>` : ''}</td>
            <td class="num">${formatBRL(p.price_cents)}</td>
            <td class="actions">
              <button class="btn text small" data-edit="${p.id}">Editar</button>
              <button class="btn danger small" data-delete="${p.id}">Excluir</button>
            </td>
          </tr>`)}
        </tbody>
      </table>
      ${products.length ? '' : html`<p class="empty">Nenhum produto cadastrado.</p>`}
      ${Pagination(productsPage)}`;
  }
}
