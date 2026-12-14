import { ValidationError } from './errors.ts';
import { text, integer, isoDate, field } from './validation.ts';
import type { Customer } from './customer.ts';
import type { Product } from './product.ts';

// Displayed to the user and printed on the receipt, so the values stay in Portuguese.
export const PAYMENT_METHODS = Object.freeze([
  'Dinheiro', 'PIX', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência bancária', 'Outro',
] as const);

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const MAX_AMOUNT_CENTS = 1_000_000_000_00;
export const MAX_ITEMS = 200;

export interface SaleItem {
  /** null when the product row no longer exists (the description keeps what was sold). */
  product_id: number | null;
  description: string;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number;
}

/** A validated sale, before it is saved. The customer's data is a copy taken at sale time. */
export interface NewSale {
  customer_id: number;
  customer_name: string;
  customer_document: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  /** YYYY-MM-DD */
  date: string;
  payment_method: string;
  notes: string;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  items: SaleItem[];
}

/** A saved sale. id: public UUID v7. seq: internal sequence, used only to derive the receipt number. */
export interface Sale extends NewSale {
  id: string;
  seq: number;
  created_at: string;
  updated_at: string | null;
  /** When the sale was marked as paid; null while open. A paid sale is closed: it can't be edited or deleted. */
  paid_at: string | null;
}

/** Sale row as listed (without items). */
export type SaleListing = Omit<Sale, 'items'> & { item_count: number };

/** Lookups the domain needs to validate a sale. They return undefined for unknown or unusable records. */
export interface SaleLookups {
  findActiveProduct: (id: number) => Product | undefined;
  findActiveCustomer: (id: number) => Customer | undefined;
}

/**
 * Validates raw input and builds a sale with computed totals.
 * The customer's data is copied into the sale, so later edits to the customer don't change the receipt.
 */
export function createSale(input: unknown, { findActiveProduct, findActiveCustomer }: SaleLookups): NewSale {
  const rawCustomer = field(input, 'customer_id');
  if (rawCustomer == null || rawCustomer === '') throw new ValidationError('Selecione o cliente da venda.');
  const customerId = integer(rawCustomer, 'cliente', { min: 1 });
  const customer = findActiveCustomer(customerId);
  if (!customer) throw new ValidationError('Cliente não encontrado.');

  const header = {
    customer_id: customer.id,
    customer_name: customer.name,
    customer_document: customer.document,
    customer_phone: customer.phone,
    customer_email: customer.email,
    customer_address: customer.address,
    date: isoDate(field(input, 'date'), 'data'),
    payment_method: text(field(input, 'payment_method'), 'forma de pagamento', { required: true, max: 50 }),
    notes: text(field(input, 'notes'), 'observações', { max: 1000 }),
  };
  const discount = integer(field(input, 'discount_cents') ?? 0, 'desconto', { min: 0, max: MAX_AMOUNT_CENTS });

  if (!(PAYMENT_METHODS as readonly string[]).includes(header.payment_method)) {
    throw new ValidationError('Forma de pagamento inválida.');
  }
  const rawItems = field(input, 'items');
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ValidationError('A venda precisa ter pelo menos um item.');
  }
  if (rawItems.length > MAX_ITEMS) throw new ValidationError(`Máximo de ${MAX_ITEMS} itens por venda.`);

  const items = rawItems.map((raw: unknown, idx) => createSaleItem(raw, idx + 1, findActiveProduct));

  const subtotal = items.reduce((sum, i) => sum + i.subtotal_cents, 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > MAX_AMOUNT_CENTS) {
    throw new ValidationError('Valor total da venda excede o limite permitido.');
  }
  if (discount > subtotal) {
    throw new ValidationError('O desconto não pode ser maior que o subtotal.');
  }

  return {
    ...header,
    subtotal_cents: subtotal,
    discount_cents: discount,
    total_cents: subtotal - discount,
    items,
  };
}

/**
 * Builds one line item. With a product_id it is a catalog item (the catalog price is used when no unit price is
 * given). Without one it is a free-text item (e.g. a service): description and unit price are required.
 */
function createSaleItem(raw: unknown, n: number, findActiveProduct: SaleLookups['findActiveProduct']): SaleItem {
  const rawProduct = field(raw, 'product_id');
  const quantity = integer(field(raw, 'quantity'), `quantidade do item ${n}`, { min: 1, max: 1_000_000 });
  const rawPrice = field(raw, 'unit_price_cents');
  const priceOf = (fallback?: number) => (rawPrice == null && fallback !== undefined
    ? fallback
    : integer(rawPrice, `preço do item ${n}`, { min: 0, max: MAX_AMOUNT_CENTS }));

  if (rawProduct == null || rawProduct === '') {
    const description = text(field(raw, 'description'), `descrição do item ${n}`, { required: true, max: 200 });
    const unitPrice = priceOf();
    return { product_id: null, description, quantity, unit_price_cents: unitPrice, subtotal_cents: quantity * unitPrice };
  }

  const productId = integer(rawProduct, `produto do item ${n}`, { min: 1 });
  const product = findActiveProduct(productId);
  if (!product) throw new ValidationError(`Produto do item ${n} não encontrado.`);
  const unitPrice = priceOf(product.price_cents);

  return {
    product_id: product.id,
    description: product.name,
    quantity,
    unit_price_cents: unitPrice,
    subtotal_cents: quantity * unitPrice,
  };
}
