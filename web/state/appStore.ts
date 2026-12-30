import { createStore } from '../core/store.ts';
import { analyticsApi, companyApi, productApi, customerApi, saleApi } from '../services/api.ts';
import { today } from '../core/format.ts';
import type {
  Company, CustomerData, CustomerSummary, Page, PageQuery, Product, ProductData, Sale, SaleInput, SaleListing, TimelinePoint,
} from '../types.ts';

const RECENT_SALES = 5;

export interface AppState {
  company: Company;
  /** Whole catalog and register, for the pickers; the tables show the *Page entries. */
  products: Product[];
  customers: CustomerSummary[];
  productsPage: Page<Product>;
  customersPage: Page<CustomerSummary>;
  salesPage: Page<SaleListing>;
  /** Newest sales, for the home page. */
  recentSales: SaleListing[];
  /** This month's sales by day. */
  monthSales: TimelinePoint[];
  paymentMethods: string[];
}

const emptyPage = { items: [], total: 0, page: 1, page_size: 5 };

export const store = createStore<AppState>({
  company: { name: '', document: '', address: '', city: '', phone: '', email: '' },
  products: [],
  customers: [],
  productsPage: emptyPage,
  customersPage: emptyPage,
  salesPage: emptyPage,
  recentSales: [],
  monthSales: [],
  paymentMethods: [],
});

/**
 * Creates the loader of one table's page. Called without arguments it reloads what the table shows.
 * Responses may arrive out of order (typing in the search): only the latest request reaches the store.
 */
function pageLoader<T>(fetchPage: (query: PageQuery) => Promise<Page<T>>, save: (page: Page<T>) => void) {
  let query: PageQuery = { page: 1, search: '' };
  let latest = 0;
  return async (change: Partial<PageQuery> = {}): Promise<void> => {
    query = { ...query, ...change };
    const request = ++latest;
    const page = await fetchPage(query);
    if (request !== latest) return;
    query = { ...query, page: page.page }; // the server may answer with an earlier page (rows were deleted)
    save(page);
  };
}

const loadProductsPage = pageLoader(productApi.page, (productsPage) => store.setState({ productsPage }));
const loadCustomersPage = pageLoader(customerApi.page, (customersPage) => store.setState({ customersPage }));
const loadSalesPage = pageLoader(saleApi.page, (salesPage) => store.setState({ salesPage }));

/** Recent sales and this month's figures (home page). */
async function loadSalesOverview(): Promise<void> {
  const month = today().slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number) as [number, number];
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const [recentSales, analytics] = await Promise.all([
    saleApi.recent(RECENT_SALES), analyticsApi.get(`${month}-01`, `${month}-${lastDay}`),
  ]);
  store.setState({ recentSales, monthSales: analytics.timeline.points });
}

/** Actions: call the API and keep the store in sync. Components never fetch directly. */
export const actions = {
  async loadAll(): Promise<void> {
    const [company, paymentMethods] = await Promise.all([
      companyApi.get(), saleApi.paymentMethods(), actions.loadProducts(), actions.loadCustomers(), actions.loadSales(),
    ]);
    store.setState({ company, paymentMethods });
  },

  /** Changes the page or the search term of a table. */
  loadProductsPage,
  loadCustomersPage,
  loadSalesPage,

  async saveCompany(data: Company): Promise<void> {
    store.setState({ company: await companyApi.update(data) });
  },

  async loadProducts(): Promise<void> {
    const [products] = await Promise.all([productApi.list(), loadProductsPage()]);
    store.setState({ products });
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
    const [customers] = await Promise.all([customerApi.list(), loadCustomersPage()]);
    store.setState({ customers });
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
    await Promise.all([loadSalesPage(), loadSalesOverview()]);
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
