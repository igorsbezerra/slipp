// HTTP client for the backend API. Response types are the contract in ../types.ts.

import type {
  Analytics, Company, CustomerData, CustomerSummary, Customer, Page, PageQuery, Product, ProductData, Sale, SaleInput, SaleListing,
} from '../types.ts';

async function request<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error;
    throw new Error(message || `Erro ${res.status}`);
  }
  return data as T;
}

/** Rows shown per page in the tables. */
const PAGE_SIZE = 5;

const getPage = <T>(path: string, { page, search }: PageQuery, pageSize = PAGE_SIZE) =>
  request<Page<T>>(`${path}?${new URLSearchParams({ page: String(page), page_size: String(pageSize), q: search })}`);

export const companyApi = {
  get: () => request<Company>('/company'),
  update: (company: Company) => request<Company>('/company', { method: 'PUT', body: company }),
};

export const productApi = {
  /** Whole catalog, for the pickers. */
  list: () => request<Product[]>('/products'),
  page: (query: PageQuery) => getPage<Product>('/products', query),
  create: (product: ProductData) => request<Product>('/products', { method: 'POST', body: product }),
  update: (id: number, product: ProductData) => request<Product>(`/products/${id}`, { method: 'PUT', body: product }),
  remove: (id: number) => request<void>(`/products/${id}`, { method: 'DELETE' }),
};

export const customerApi = {
  /** Every customer, for the pickers. */
  list: () => request<CustomerSummary[]>('/customers'),
  page: (query: PageQuery) => getPage<CustomerSummary>('/customers', query),
  create: (customer: CustomerData) => request<Customer>('/customers', { method: 'POST', body: customer }),
  update: (id: number, customer: CustomerData) => request<Customer>(`/customers/${id}`, { method: 'PUT', body: customer }),
  remove: (id: number) => request<void>(`/customers/${id}`, { method: 'DELETE' }),
};

export const analyticsApi = {
  /** Sales analytics for an inclusive period (YYYY-MM-DD). */
  get: (from: string, to: string) => request<Analytics>(`/analytics?${new URLSearchParams({ from, to })}`),
};

export const saleApi = {
  page: (query: PageQuery) => getPage<SaleListing>('/sales', query),
  /** The newest sales. */
  recent: async (count: number) => (await getPage<SaleListing>('/sales', { page: 1, search: '' }, count)).items,
  get: (id: string) => request<Sale>(`/sales/${id}`),
  create: (sale: SaleInput) => request<Sale>('/sales', { method: 'POST', body: sale }),
  update: (id: string, sale: SaleInput) => request<Sale>(`/sales/${id}`, { method: 'PUT', body: sale }),
  remove: (id: string) => request<void>(`/sales/${id}`, { method: 'DELETE' }),
  setPaid: (id: string, paid: boolean) => request<Sale>(`/sales/${id}/payment`, { method: paid ? 'PUT' : 'DELETE' }),
  paymentMethods: () => request<string[]>('/payment-methods'),
  receiptUrl: (id: string, { inline = false } = {}): string => `/api/sales/${id}/receipt${inline ? '?inline=1' : ''}`,

  /** Fetches the PDF and saves it; resolves when the file has arrived, so the button can show progress. */
  async downloadReceipt(id: string): Promise<void> {
    const res = await fetch(saleApi.receiptUrl(id));
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || `Erro ${res.status}`);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'recibo.pdf';
    document.body.append(a);
    a.click();
    a.remove();
    // Revoked later: some browsers read the blob only after the click returns.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  },
};
