// Outbound ports: contracts the application core needs from the outside world.
// Adapters (src/adapters/*) implement them; the core never imports an adapter.
// Repository methods are asynchronous: the database may be remote (Turso).

import type { Company } from '../domain/company.ts';
import type { Product, ProductData } from '../domain/product.ts';
import type { Customer, CustomerData, CustomerSummary } from '../domain/customer.ts';
import type { Sale, NewSale, SaleListing } from '../domain/sale.ts';
import type { Period } from '../domain/period.ts';
import type { PageQuery, PageRows } from './pagination.ts';
import type { WithReceiptNumber } from '../domain/receipt.ts';

export interface CompanyRepository {
  get(): Promise<Company>;
  save(company: Company): Promise<Company>;
}

export interface ProductRepository {
  findAll(opts?: { includeInactive?: boolean }): Promise<Product[]>;
  /** Active products by name; search matches name and description. */
  findPage(query: PageQuery): Promise<PageRows<Product>>;
  findById(id: number): Promise<Product | undefined>;
  findActiveById(id: number): Promise<Product | undefined>;
  /** Active and inactive, in any order. */
  findByIds(ids: number[]): Promise<Product[]>;
  create(data: ProductData): Promise<Product>;
  update(id: number, data: ProductData): Promise<Product>;
  /** false when no active product matched. */
  deactivate(id: number): Promise<boolean>;
}

export interface CustomerRepository {
  /** Active customers only, by name. */
  findAll(opts?: { search?: string }): Promise<CustomerSummary[]>;
  /** Same order and search as findAll. */
  findPage(query: PageQuery): Promise<PageRows<CustomerSummary>>;
  findById(id: number): Promise<Customer | undefined>;
  findActiveById(id: number): Promise<Customer | undefined>;
  create(data: CustomerData): Promise<Customer>;
  update(id: number, data: CustomerData): Promise<Customer>;
  /** false when no active customer matched. */
  deactivate(id: number): Promise<boolean>;
}

/**
 * Sales are identified by their public UUID (`id`); the integer `seq` is assigned by the repository.
 */
export interface SaleRepository {
  /** Newest first, without items. */
  findAll(): Promise<SaleListing[]>;
  /** Same order as findAll; search matches customer name and receipt number. */
  findPage(query: PageQuery): Promise<PageRows<SaleListing>>;
  /** Includes items. */
  findById(id: string): Promise<Sale | undefined>;
  /** Saves the sale and its items atomically. */
  create(sale: NewSale & { id: string }): Promise<Sale>;
  /** Replaces the sale and its items atomically; undefined when the sale doesn't exist. */
  update(id: string, sale: NewSale): Promise<Sale | undefined>;
  /** Marks as paid (keeping the first payment time) or reopens; undefined when the sale doesn't exist. */
  setPaid(id: string, paid: boolean): Promise<Sale | undefined>;
  /** false when nothing was deleted. */
  delete(id: string): Promise<boolean>;
}

export interface SalesSummary {
  sale_count: number;
  revenue_cents: number;
  customer_count: number;
  items_sold: number;
}

export interface DailyRevenue {
  /** YYYY-MM-DD */
  day: string;
  sale_count: number;
  revenue_cents: number;
}

export interface PaymentMethodTotal {
  name: string;
  sale_count: number;
  revenue_cents: number;
}

export interface ProductTotal {
  name: string;
  product_id: number | null;
  quantity: number;
  sale_count: number;
  revenue_cents: number;
}

export interface CustomerTotal {
  customer_id: number;
  name: string;
  sale_count: number;
  revenue_cents: number;
  last_sale_date: string;
}

export interface WeekdayTotal {
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  sale_count: number;
  revenue_cents: number;
}

/** Read-only sales aggregations. Every method takes an inclusive period. */
export interface AnalyticsRepository {
  summary(period: Period): Promise<SalesSummary>;
  /** Days with sales only. */
  revenueByDay(period: Period): Promise<DailyRevenue[]>;
  byPaymentMethod(period: Period): Promise<PaymentMethodTotal[]>;
  /** By revenue. */
  topProducts(period: Period, limit: number): Promise<ProductTotal[]>;
  /** By revenue. */
  topCustomers(period: Period, limit: number): Promise<CustomerTotal[]>;
  /** Weekdays without sales are omitted. */
  byWeekday(period: Period): Promise<WeekdayTotal[]>;
}

export interface ReceiptRenderer {
  render(data: { company: Company; sale: WithReceiptNumber<Sale> }): Promise<Buffer>;
}
