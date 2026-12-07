import { all, one, type Database } from './database.ts';
import type { Period } from '../../domain/period.ts';
import type {
  AnalyticsRepository, SalesSummary, DailyRevenue, PaymentMethodTotal, ProductTotal, CustomerTotal, WeekdayTotal,
} from '../../application/ports.ts';

/**
 * libSQL implementation of the AnalyticsRepository port: read-only aggregations over sales.
 * Every query takes an inclusive period { from, to } (YYYY-MM-DD).
 */
export function createSqliteAnalyticsRepository(db: Database): AnalyticsRepository {
  const IN_PERIOD = 'substr(s.date, 1, 10) BETWEEN :from AND :to';

  const sql = {
    summary: `
      SELECT COUNT(*) AS sale_count,
             COALESCE(SUM(s.total_cents), 0) AS revenue_cents,
             COUNT(DISTINCT s.customer_id) AS customer_count,
             COALESCE((SELECT SUM(i.quantity) FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE ${IN_PERIOD}), 0)
               AS items_sold
      FROM sales s WHERE ${IN_PERIOD}
    `,
    byDay: `
      SELECT substr(s.date, 1, 10) AS day, COUNT(*) AS sale_count, SUM(s.total_cents) AS revenue_cents
      FROM sales s WHERE ${IN_PERIOD}
      GROUP BY day ORDER BY day
    `,
    byPaymentMethod: `
      SELECT s.payment_method AS name, COUNT(*) AS sale_count, SUM(s.total_cents) AS revenue_cents
      FROM sales s WHERE ${IN_PERIOD}
      GROUP BY s.payment_method ORDER BY revenue_cents DESC, name
    `,
    // Grouped by product; items whose product row is gone fall back to the description printed on the receipt.
    topProducts: `
      SELECT COALESCE(p.name, MAX(i.description)) AS name, i.product_id,
             SUM(i.quantity) AS quantity, COUNT(DISTINCT s.id) AS sale_count, SUM(i.subtotal_cents) AS revenue_cents
      FROM sale_items i
      JOIN sales s ON s.id = i.sale_id
      LEFT JOIN products p ON p.id = i.product_id
      WHERE ${IN_PERIOD}
      GROUP BY COALESCE(CAST(i.product_id AS TEXT), 'd:' || i.description)
      ORDER BY revenue_cents DESC, name
      LIMIT :limit
    `,
    topCustomers: `
      SELECT s.customer_id, COALESCE(c.name, MAX(s.customer_name)) AS name,
             COUNT(*) AS sale_count, SUM(s.total_cents) AS revenue_cents, MAX(s.date) AS last_sale_date
      FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
      WHERE ${IN_PERIOD}
      GROUP BY s.customer_id
      ORDER BY revenue_cents DESC, name
      LIMIT :limit
    `,
    // %w: 0 = Sunday … 6 = Saturday
    byWeekday: `
      SELECT CAST(strftime('%w', substr(s.date, 1, 10)) AS INTEGER) AS weekday,
             COUNT(*) AS sale_count, SUM(s.total_cents) AS revenue_cents
      FROM sales s WHERE ${IN_PERIOD}
      GROUP BY weekday
    `,
  };

  const range = ({ from, to }: Period) => ({ from, to });

  return {
    // An aggregate without GROUP BY always returns exactly one row.
    summary: async (period) => (await one<SalesSummary>(db, sql.summary, range(period)))!,
    revenueByDay: (period) => all<DailyRevenue>(db, sql.byDay, range(period)),
    byPaymentMethod: (period) => all<PaymentMethodTotal>(db, sql.byPaymentMethod, range(period)),
    topProducts: (period, limit) => all<ProductTotal>(db, sql.topProducts, { ...range(period), limit }),
    topCustomers: (period, limit) => all<CustomerTotal>(db, sql.topCustomers, { ...range(period), limit }),
    byWeekday: (period) => all<WeekdayTotal>(db, sql.byWeekday, range(period)),
  };
}
