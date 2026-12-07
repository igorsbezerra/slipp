import { text, field } from './validation.ts';

export interface Company {
  name: string;
  document: string;
  address: string;
  city: string;
  phone: string;
  email: string;
}

/** Issuer data a new database starts with. Editable afterwards on the Empresa page. */
export const DEFAULT_COMPANY: Readonly<Company> = Object.freeze({
  name: 'Gran Detail Revitalização e Higienização LTDA.',
  document: '66.206.948/0001-06',
  address: 'Rua Vereador Juvenal Silva, 112',
  city: 'São Carlos - SP',
  phone: '(16) 99601-4904',
  email: '',
});

/** Validates raw input and returns a Company. */
export function createCompany(input: unknown = {}): Company {
  return {
    name: text(field(input, 'name'), 'nome / razão social', { required: true, max: 200 }),
    document: text(field(input, 'document'), 'CPF/CNPJ', { max: 30 }),
    address: text(field(input, 'address'), 'endereço', { max: 300 }),
    city: text(field(input, 'city'), 'cidade', { max: 100 }),
    phone: text(field(input, 'phone'), 'telefone', { max: 30 }),
    email: text(field(input, 'email'), 'e-mail', { max: 200 }),
  };
}
