import { createCustomerData, type Customer, type CustomerSummary } from '../domain/customer.ts';
import { NotFoundError } from '../domain/errors.ts';
import { findPage, type Page, type PageInput } from './pagination.ts';
import type { CustomerRepository } from './ports.ts';

const notFound = () => new NotFoundError('Cliente não encontrado.');

/** Use cases for the customer register. */
export function createCustomerService({ customerRepository }: { customerRepository: CustomerRepository }) {
  return {
    /** Active customers with their sales count and total, optionally filtered by name, document, phone or e-mail. */
    listCustomers: ({ search = '' }: { search?: unknown } = {}): Promise<CustomerSummary[]> =>
      customerRepository.findAll({ search: String(search).trim() }),

    /** One page of listCustomers. */
    listCustomersPage: (input: PageInput): Promise<Page<CustomerSummary>> => findPage(input, customerRepository.findPage),

    async getCustomer(id: number): Promise<Customer> {
      const customer = await customerRepository.findById(id);
      if (!customer) throw notFound();
      return customer;
    },

    createCustomer: async (input: unknown): Promise<Customer> => customerRepository.create(createCustomerData(input)),

    async updateCustomer(id: number, input: unknown): Promise<Customer> {
      const data = createCustomerData(input);
      if (!(await customerRepository.findById(id))) throw notFound();
      return customerRepository.update(id, data);
    },

    /** Soft delete: the customer leaves the register, but past sales and receipts stay intact. */
    async deleteCustomer(id: number): Promise<void> {
      if (!(await customerRepository.deactivate(id))) throw notFound();
    },
  };
}

export type CustomerService = ReturnType<typeof createCustomerService>;
