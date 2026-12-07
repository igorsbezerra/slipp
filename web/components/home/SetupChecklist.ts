import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { store } from '../../state/appStore.ts';

/** First-steps guide, shown until the company, a product and a customer exist. */
export class SetupChecklist extends Component {
  static override tagName = 'section';
  static override className = 'card setup';

  constructor() {
    super();
    this.subscribe(store);
  }

  override template() {
    const { company, products, customers } = store.getState();
    const companyDone = !!company.name;
    const productsDone = products.length > 0;
    const customersDone = customers.length > 0;
    this.el.hidden = companyDone && productsDone && customersDone;

    return html`
      <h2>Primeiros passos</h2>
      <ol>
        <li class="${companyDone ? 'done' : ''}">
          <button class="btn text small" data-go="company">Cadastre os dados da empresa</button>
          — eles aparecem no cabeçalho e na assinatura dos recibos.
        </li>
        <li class="${productsDone ? 'done' : ''}">
          <button class="btn text small" data-go="products">Cadastre seus produtos</button> com nome e preço.
        </li>
        <li class="${customersDone ? 'done' : ''}">
          <button class="btn text small" data-go="customers">Cadastre seus clientes</button> com nome e contato.
        </li>
        <li>Registre uma venda e baixe o recibo.</li>
      </ol>`;
  }
}
