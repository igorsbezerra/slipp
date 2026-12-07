import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { Icon, type IconName } from '../Icon.ts';

const SHORTCUTS: { route: string; icon: IconName; title: string; text: string; featured?: boolean }[] = [
  { route: 'new-sale', icon: 'plus', title: 'Nova venda', text: 'Registrar venda e baixar o recibo', featured: true },
  { route: 'sales', icon: 'receipt', title: 'Vendas', text: 'Consultar vendas e reemitir recibos' },
  { route: 'customers', icon: 'users', title: 'Clientes', text: 'Cadastrar e consultar clientes' },
  { route: 'products', icon: 'box', title: 'Produtos', text: 'Cadastrar e editar produtos e preços' },
  { route: 'company', icon: 'building', title: 'Empresa', text: 'Dados do emitente dos recibos' },
];

/** Grid of large shortcut buttons for the main actions. */
export class QuickAccess extends Component {
  static override className = 'quick-access';

  override template() {
    return SHORTCUTS.map((s) => html`
      <button class="quick-tile ${s.featured ? 'featured' : ''}" data-go="${s.route}">
        ${Icon(s.icon)}
        <strong>${s.title}</strong>
        <span>${s.text}</span>
      </button>`);
  }
}
