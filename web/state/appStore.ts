import { createStore } from '../core/store.ts';
import { companyApi, productApi, customerApi, saleApi } from '../services/api.ts';
import type { Company, CustomerData, CustomerSummary, Product, ProductData, Sale, SaleInput, SaleListing } from '../types.ts';

export interface AppState {
  company: Company;
  products: Product[];
  customers: CustomerSummary[];
  sales: SaleListing[];
  paymentMethods: string[];
}

export const store = createStore<AppState>({
  company: { name: '', document: '', address: '', city: '', phone: '', email: '' },
  products: [],
  customers: [],
  sales: [],
  paymentMethods: [],
});

/** Actions: call the API and keep the store in sync. Components never fetch directly. */
export const actions = {
  async loadAll(): Promise<void> {
    const [company, products, customers, sales, paymentMethods] = await Promise.all([
      companyApi.get(), productApi.list(), customerApi.list(), saleApi.list(), saleApi.paymentMethods(),
    ]);
    store.setState({ company, products, customers, sales, paymentMethods });
  },

  async saveCompany(data: Company): Promise<void> {
    store.setState({ company: await companyApi.update(data) });
  },

  async loadProducts(): Promise<void> {
    store.setState({ products: await productApi.list() });
  },

  /** Creates the product when id is null. */
  async saveProduct(id: number | null, data: ProductData): Promise<void> {
    if (id) await productApi.update(id, data);
    else await productApi.create(data);
    await actions.loadProducts();
  },

  async deleteProduct(id: number): Promise<void> {
    await productApi.remove(id);
    await actions.loadProducts();
  },

  async loadCustomers(): Promise<void> {
    store.setState({ customers: await customerApi.list() });
  },

  /** Creates the customer when id is null. */
  async saveCustomer(id: number | null, data: CustomerData): Promise<void> {
    if (id) await customerApi.update(id, data);
    else await customerApi.create(data);
    await actions.loadCustomers();
  },

  async deleteCustomer(id: number): Promise<void> {
    await customerApi.remove(id);
    await actions.loadCustomers();
  },

  async loadSales(): Promise<void> {
    store.setState({ sales: await saleApi.list() });
  },

  /** Full sale with items (not kept in the store). */
  getSale: (id: string): Promise<Sale> => saleApi.get(id),

  async registerSale(data: SaleInput): Promise<Sale> {
    const sale = await saleApi.create(data);
    await Promise.all([actions.loadSales(), actions.loadCustomers()]);
    return sale;
  },

  async updateSale(id: string, data: SaleInput): Promise<Sale> {
    const sale = await saleApi.update(id, data);
    await Promise.all([actions.loadSales(), actions.loadCustomers()]);
    return sale;
  },

  async setSalePaid(id: string, paid: boolean): Promise<Sale> {
    const sale = await saleApi.setPaid(id, paid);
    await actions.loadSales();
    return sale;
  },

  async deleteSale(id: string): Promise<void> {
    await saleApi.remove(id);
    await Promise.all([actions.loadSales(), actions.loadCustomers()]);
  },
};
