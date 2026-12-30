// Shapes of the JSON the API sends and receives (see the backend's src/domain and src/application).
// The browser build is separate from the server's, so the contract is restated here.
// Money is always in cents; dates are YYYY-MM-DD.

/** One page of a list: GET /api/{products,customers,sales}?page= */
export interface Page<T> {
  items: T[];
  /** Matching rows across every page. */
  total: number;
  /** 1-based. */
  page: number;
  page_size: number;
}

export interface PageQuery {
  page: number;
  search: string;
}

export interface Company {
  name: string;
  document: string;
  address: string;
  city: string;
  phone: string;
  email: string;
}

export interface ProductData {
  name: string;
  description: string;
  price_cents: number;
}

export interface Product extends ProductData {
  id: number;
  active: number;
  created_at: string;
}

export interface CustomerData {
  name: string;
  document: string;
  phone: string;
  email: string;
  address: string;
}

export interface Customer extends CustomerData {
  id: number;
  active: number;
  created_at: string;
}

/** Customer with purchase totals, as listed by GET /api/customers. */
export interface CustomerSummary extends Customer {
  sale_count: number;
  total_cents: number;
}

export interface SaleItem {
  product_id: number | null;
  description: string;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number;
}

interface SaleHeader {
  /** UUID v7 */
  id: string;
  receipt_number: string;
  customer_id: number;
  customer_name: string;
  customer_document: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  date: string;
  payment_method: string;
  notes: string;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  created_at: string;
  updated_at: string | null;
  /** null while open; a paid sale is closed. */
  paid_at: string | null;
}

/** GET /api/sales/:id */
export interface Sale extends SaleHeader {
  items: SaleItem[];
}

/** Listed by GET /api/sales (without items). */
export interface SaleListing extends SaleHeader {
  item_count: number;
}

/** Body of POST/PUT /api/sales. */
export interface SaleInput {
  customer_id: number;
  date: string;
  payment_method: string;
  /** Without product_id the item is free text (a service) and description is required. */
  items: { product_id?: number; description?: string; quantity: number; unit_price_cents: number }[];
}

export interface Period {
  from: string;
  to: string;
  days: number;
}

export interface SalesSummary {
  sale_count: number;
  revenue_cents: number;
  customer_count: number;
  items_sold: number;
  average_ticket_cents: number;
}

export interface TimelinePoint {
  /** YYYY-MM-DD (daily) or YYYY-MM (monthly) */
  key: string;
  sale_count: number;
  revenue_cents: number;
}

export interface WeekdayTotal {
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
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
  average_ticket_cents: number;
}

/** GET /api/analytics */
export interface Analytics {
  period: Period;
  previous_period: Period;
  summary: SalesSummary;
  previous_summary: SalesSummary;
  timeline: { granularity: 'day' | 'month'; points: TimelinePoint[] };
  by_weekday: WeekdayTotal[];
  by_payment_method: PaymentMethodTotal[];
  top_products: ProductTotal[];
  top_customers: CustomerTotal[];
}
