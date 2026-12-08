import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { showToast, showError } from '../core/toast.ts';
import { store, actions } from '../state/appStore.ts';
import { field, formValues } from '../core/forms.ts';
import { withLoading } from '../core/loading.ts';
import type { Company } from '../types.ts';

const FIELDS: (keyof Company)[] = ['name', 'document', 'phone', 'address', 'city', 'email'];

/** Issuing company data form. Fills itself from the store when the company loads. */
export class CompanyForm extends Component {
  static override tagName = 'form';
  static override className = 'card narrow';

  readonly form = this.el as HTMLFormElement;

  constructor() {
    super();
    this.form.noValidate = true;
    this.render();
    this.fill(store.getState().company);

    let lastCompany = store.getState().company;
    store.subscribe(({ company }) => {
      if (company !== lastCompany) this.fill((lastCompany = company));
    });
    this.el.addEventListener('submit', (e) => { e.preventDefault(); void withLoading(this.$<HTMLButtonElement>('[type="submit"]'), () => this.submit()); });
  }

  override template() {
    return html`
      <p class="hint">Estes dados aparecem no cabeçalho e na assinatura de todos os recibos.</p>
      <div class="fields">
        <label class="wide">Nome / Razão social *<input name="name" required maxlength="200"></label>
        <label>CPF/CNPJ<input name="document" maxlength="30"></label>
        <label>Telefone<input name="phone" maxlength="30"></label>
        <label class="wide">Endereço<input name="address" maxlength="300"></label>
        <label>Cidade/UF<input name="city" maxlength="100" placeholder="São Paulo - SP"></label>
        <label>E-mail<input name="email" type="email" maxlength="200"></label>
      </div>
      <div class="buttons"><button type="submit" class="btn primary">Salvar dados</button></div>`;
  }

  fill(company: Company): void {
    for (const name of FIELDS) field(this.form, name).value = company[name] ?? '';
  }

  focus(): void {
    field(this.form, 'name').focus();
  }

  async submit(): Promise<void> {
    try {
      await actions.saveCompany(formValues(this.form) as unknown as Company);
      showToast('Dados da empresa salvos.');
    } catch (err) { showError(err); }
  }
}
