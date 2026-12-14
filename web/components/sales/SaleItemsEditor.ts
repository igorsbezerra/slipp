import { Component } from '../../core/Component.ts';
import { html, unwrap } from '../../core/html.ts';
import { formatBRL, parseBRL, centsToInput } from '../../core/format.ts';
import { store } from '../../state/appStore.ts';
import { Autocomplete } from '../Autocomplete.ts';
import type { Product, SaleItem } from '../../types.ts';

/** What the editor needs to know about a product. */
type CatalogProduct = Pick<Product, 'id' | 'name' | 'price_cents'>;

/** An element of a row's own template (always present). */
function cell<T extends Element = HTMLInputElement>(tr: HTMLTableRowElement, selector: string): T {
  const el = tr.querySelector<T>(selector);
  if (!el) throw new Error(`Linha de item sem "${selector}".`);
  return el;
}

/** A row as typed: price in cents, NaN when it can't be parsed. */
export interface ItemRow {
  /** 'product': picked from the catalog. 'service': free-text description. */
  kind: 'product' | 'service';
  product_id: number;
  description: string;
  quantity: number;
  price: number;
}

/**
 * Editable list of sale items (product, quantity, unit price).
 * Rows are managed imperatively so typing is never interrupted by a re-render.
 */
export class SaleItemsEditor extends Component<{ onChange: () => void }> {
  static override className = 'sale-items';

  /** Products of an edited sale that are no longer in the catalog. */
  private extraProducts: CatalogProduct[] = [];
  /** Product picker of each row. */
  private readonly pickers = new WeakMap<HTMLTableRowElement, Autocomplete>();

  constructor(props: { onChange: () => void }) {
    super(props);
    this.render();

    this.on('click', '[data-add-item]', () => this.addItem());
    this.on('click', '[data-add-service]', () => this.addItem(undefined, true));
    this.on('click', '[data-remove-item]', (e, btn) => { btn.closest('tr')?.remove(); this.changed(); });
    this.on('input', 'input.qty, input.price, input.desc', () => this.changed());
  }

  override template() {
    return html`
      <table class="table items">
        <thead><tr><th>Produto / serviço</th><th class="qty">Qtd.</th><th class="price">Valor unit.</th><th class="num">Subtotal</th><th></th></tr></thead>
        <tbody></tbody>
      </table>
      <p class="empty" data-no-products hidden>Nenhum produto cadastrado: adicione um serviço com texto livre.</p>
      <button type="button" class="btn secondary" data-add-item>+ Adicionar produto</button>
      <button type="button" class="btn secondary" data-add-service>+ Adicionar serviço (texto livre)</button>`;
  }

  get tbody(): HTMLTableSectionElement {
    return this.$<HTMLTableSectionElement>('tbody');
  }

  /** Active products plus the edited sale's products that were removed from the catalog. */
  catalog(): CatalogProduct[] {
    return [...store.getState().products, ...this.extraProducts];
  }

  productOptions() {
    return this.catalog().map((p) => ({ value: p.id, label: p.name, hint: formatBRL(p.price_cents) }));
  }

  /** Product picker of a row; choosing a product fills in its price. */
  createPicker(tr: HTMLTableRowElement): Autocomplete {
    const picker = new Autocomplete({
      ariaLabel: 'Produto',
      placeholder: 'Digite o nome do produto…',
      getOptions: () => this.productOptions(),
      onSelect: (value) => {
        const product = this.catalog().find((p) => p.id === Number(value));
        if (product) cell(tr, '.price').value = centsToInput(product.price_cents);
        this.changed();
      },
    });
    this.pickers.set(tr, picker);
    return picker;
  }

  /** Appends a row, optionally prefilled with a saved item. */
  addItem(item?: SaleItem, service = false): void {
    const isService = service || (item != null && item.product_id == null);
    const tr = document.createElement('tr');
    tr.dataset.kind = isService ? 'service' : 'product';
    tr.innerHTML = unwrap(html`
      <td data-product></td>
      <td><input class="qty" type="number" min="1" step="1" value="${item?.quantity ?? 1}" aria-label="Quantidade"></td>
      <td><input class="price" inputmode="decimal" placeholder="0,00" aria-label="Valor unitário"
        value="${item ? centsToInput(item.unit_price_cents) : ''}"></td>
      <td class="num subtotal">${formatBRL(0)}</td>
      <td><button type="button" class="btn danger small" data-remove-item data-tooltip="Remover item" aria-label="Remover item">✕</button></td>`);
    const slot = cell<HTMLTableCellElement>(tr, '[data-product]');
    if (isService) {
      slot.innerHTML = unwrap(html`<input class="desc" type="text" maxlength="200" placeholder="Descreva o serviço prestado…"
        aria-label="Descrição do serviço" value="${item?.description ?? ''}">`);
      this.tbody.append(tr);
      this.changed();
      if (!item) cell(tr, '.desc').focus();
      return;
    }
    const picker = this.createPicker(tr);
    slot.append(picker.el);
    if (item) picker.value = item.product_id;
    this.tbody.append(tr);
    this.changed();
    if (!item && this.tbody.rows.length > 1) picker.focus();
  }

  /** Replaces the rows with a saved sale's items (edit mode). */
  setItems(items: SaleItem[]): void {
    const active = new Set(store.getState().products.map((p) => p.id));
    const removed = new Map<number, CatalogProduct>();
    for (const i of items) {
      if (i.product_id != null && !active.has(i.product_id) && !removed.has(i.product_id)) {
        removed.set(i.product_id, { id: i.product_id, name: i.description, price_cents: i.unit_price_cents });
      }
    }
    this.extraProducts = [...removed.values()];
    this.tbody.innerHTML = '';
    items.forEach((item) => this.addItem(item));
    this.refresh();
  }

  /** Syncs product options with the catalog. The list starts empty: rows are added by the user. */
  refresh(): void {
    const products = this.catalog();
    this.$('[data-no-products]').hidden = products.length > 0;
    this.$('[data-add-item]').hidden = products.length === 0;
    for (const tr of this.tbody.rows) this.pickers.get(tr)?.refresh();
    this.changed();
  }

  readItems(): ItemRow[] {
    return [...this.tbody.rows].map((tr) => ({
      kind: tr.dataset.kind === 'service' ? 'service' : 'product',
      product_id: Number(this.pickers.get(tr)?.value),
      description: tr.dataset.kind === 'service' ? cell(tr, '.desc').value.trim() : '',
      quantity: Number(cell(tr, '.qty').value),
      price: parseBRL(cell(tr, '.price').value),
    }));
  }

  /** Sum of valid line totals, in cents. Also updates each row's subtotal cell. */
  subtotal(): number {
    let total = 0;
    const items = this.readItems();
    [...this.tbody.rows].forEach((tr, i) => {
      const it = items[i];
      const valid = Number.isInteger(it.quantity) && it.quantity > 0 && !Number.isNaN(it.price);
      const line = valid ? it.quantity * it.price : 0;
      cell<HTMLTableCellElement>(tr, '.subtotal').textContent = formatBRL(line);
      total += line;
    });
    return total;
  }

  clear(): void {
    this.tbody.innerHTML = '';
    this.extraProducts = [];
  }

  changed(): void {
    this.props.onChange?.();
  }
}
