import { text, field } from './validation.ts';

/** Editable customer fields. */
export interface CustomerData {
  name: string;
  document: string;
  phone: string;
  email: string;
  address: string;
}

export interface Customer extends CustomerData {
  id: number;
  /** 1 = listed, 0 = deleted (hidden; past sales keep a copy of its data). */
  active: number;
  created_at: string;
}

/** Customer with its purchase totals, as listed on the Clientes page. */
export interface CustomerSummary extends Customer {
  sale_count: number;
  total_cents: number;
}

/** Validates raw input and returns the editable customer data. */
export function createCustomerData(input: unknown = {}): CustomerData {
  return {
    name: text(field(input, 'name'), 'nome', { required: true, max: 200 }),
    document: text(field(input, 'document'), 'CPF/CNPJ', { max: 30 }),
    phone: text(field(input, 'phone'), 'telefone', { max: 30 }),
    email: text(field(input, 'email'), 'e-mail', { max: 200 }),
    address: text(field(input, 'address'), 'endereço', { max: 300 }),
  };
}
