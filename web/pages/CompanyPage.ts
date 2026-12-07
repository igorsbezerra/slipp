import { Component } from '../core/Component.ts';
import { html } from '../core/html.ts';
import { CompanyForm } from '../components/CompanyForm.ts';

/** Issuing company settings. */
export class CompanyPage extends Component {
  static override tagName = 'section';
  static override className = 'page';

  readonly form = new CompanyForm();

  constructor() {
    super();
    this.children = { form: this.form };
    this.render();
  }

  override template() {
    return html`
      <div class="section-header"><h1>Dados da empresa</h1></div>
      <div data-slot="form"></div>`;
  }

  onShow(): void {
    this.form.focus();
  }
}
