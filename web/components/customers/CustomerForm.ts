import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { showToast, showError } from '../../core/toast.ts';
import { actions } from '../../state/appStore.ts';
import { field, formValues } from '../../core/forms.ts';
import { withLoading } from '../../core/loading.ts';
import type { Customer, CustomerData } from '../../types.ts';

const FIELDS: (keyof CustomerData)[] = ['name', 'document', 'phone', 'email', 'address'];

/** Create / edit customer form. Call edit(customer) to load a customer into it. */
export class CustomerForm extends Component {
  static override tagName = 'form';
  static override className = 'card';

  readonly form = this.el as HTMLFormElement;
  /** Customer being edited; null while creating one. */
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
      <h2 data-title>Novo cliente</h2>
      <div class="fields">
        <label class="wide">Nome *<input name="name" required maxlength="200"></label>
        <label>CPF/CNPJ<input name="document" maxlength="30"></label>
        <label>Telefone<input name="phone" maxlength="30"></label>
        <label class="wide">E-mail<input name="email" type="email" maxlength="200"></label>
        <label class="wide">Endereço<input name="address" maxlength="300"></label>
      </div>
      <div class="buttons">
        <button type="submit" class="btn primary">Salvar cliente</button>
        <button type="button" class="btn text" data-cancel hidden>Cancelar edição</button>
      </div>`;
  }

  edit(customer: Customer): void {
    this.editingId = customer.id;
    for (const name of FIELDS) field(this.form, name).value = customer[name] ?? '';
    this.$('[data-title]').textContent = 'Editar cliente';
    this.$('[data-cancel]').hidden = false;
    field(this.form, 'name').focus();
  }

  focus(): void {
    field(this.form, 'name').focus();
  }

  reset(): void {
    this.form.reset();
    this.editingId = null;
    this.$('[data-title]').textContent = 'Novo cliente';
    this.$('[data-cancel]').hidden = true;
    this.$$('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  }

  async submit(): Promise<void> {
    const name = field(this.form, 'name');
    name.setAttribute('aria-invalid', String(!name.value.trim()));
    if (!name.value.trim()) return showToast('Informe o nome do cliente.', 'error');

    const editing = this.editingId != null;
    try {
      await actions.saveCustomer(this.editingId, formValues(this.form) as unknown as CustomerData);
      showToast(editing ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      this.reset();
    } catch (err) { showError(err); }
  }
}
