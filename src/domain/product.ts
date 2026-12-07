import { text, integer, field } from './validation.ts';

export const MAX_PRICE_CENTS = 1_000_000_000_00; // R$ 1 billion

/** Editable product fields. Prices are in cents. */
export interface ProductData {
  name: string;
  description: string;
  price_cents: number;
}

export interface Product extends ProductData {
  id: number;
  /** 1 = in the catalog, 0 = deleted (hidden; past sales stay intact). */
  active: number;
  created_at: string;
}

/** Validates raw input and returns the editable product data. */
export function createProductData(input: unknown = {}): ProductData {
  return {
    name: text(field(input, 'name'), 'nome', { required: true, max: 200 }),
    description: text(field(input, 'description'), 'descrição', { max: 1000 }),
    price_cents: integer(field(input, 'price_cents'), 'preço', { min: 0, max: MAX_PRICE_CENTS }),
  };
}
