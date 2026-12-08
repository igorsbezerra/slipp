import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { parseBRL, centsToInput } from '../../core/format.ts';
import { showToast, showError } from '../../core/toast.ts';
import { actions } from '../../state/appStore.ts';
import { field } from '../../core/forms.ts';
import { withLoading } from '../../core/loading.ts';
import type { Product } from '../../types.ts';

/** Create / edit product form. Call edit(product) to load a product into it. */
export class ProductForm extends Component {
  static override tagName = 'form';
  static override className = 'card';

  readonly form = this.el as HTMLFormElement;
  /** Product being edited; null while creating one. */
  private editingId: number | null = null;

  constructor() {
    super();
    this.form.noValidate = true;
    this.render();

    this.form.addEventListener('submit', (e) => { e.preventDefault(); void withLoading(this.$<HTMLButtonElement>('[type="submit"]'), () => this.submit()); });
    this.on('click', '[data-cancel]', () => this.reset());
  }

  override template() {
    return html`
      <h2 data-title>Novo produto</h2>
      <div class="fields">
        <label class="wide">Nome *<input name="name" required maxlength="200"></label>
        <label class="wide">Preço (R$) *<input name="price" required inputmode="decimal" placeholder="0,00"></label>
        <label class="wide">Descrição<textarea name="description" rows="3" maxlength="1000"></textarea></label>
      </div>
      <div class="buttons">
        <button type="submit" class="btn primary">Salvar produto</button>
        <button type="button" class="btn text" data-cancel hidden>Cancelar edição</button>
      </div>`;
  }

  private get fields() {
    return {
      name: field(this.form, 'name'),
      description: field<HTMLTextAreaElement>(this.form, 'description'),
      price: field(this.form, 'price'),
    };
  }

  edit(product: Product): void {
    const f = this.fields;
    this.editingId = product.id;
    f.name.value = product.name;
    f.description.value = product.description;
    f.price.value = centsToInput(product.price_cents);
    this.$('[data-title]').textContent = 'Editar produto';
    this.$('[data-cancel]').hidden = false;
    f.name.focus();
  }

  reset(): void {
    this.form.reset();
    this.editingId = null;
    this.$('[data-title]').textContent = 'Novo produto';
    this.$('[data-cancel]').hidden = true;
    this.$$('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  }

  async submit(): Promise<void> {
    const f = this.fields;
    const price = parseBRL(f.price.value);
    f.price.setAttribute('aria-invalid', String(Number.isNaN(price) || !f.price.value.trim()));
    f.name.setAttribute('aria-invalid', String(!f.name.value.trim()));
    if (this.$$('[aria-invalid="true"]').length) return showToast('Preencha nome e um preço válido (ex.: 19,90).', 'error');

    const editing = this.editingId != null;
    try {
      await actions.saveProduct(this.editingId, { name: f.name.value, description: f.description.value, price_cents: price });
      showToast(editing ? 'Produto atualizado.' : 'Produto cadastrado.');
      this.reset();
    } catch (err) { showError(err); }
  }
}
