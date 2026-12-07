import { createPeriod, previousPeriod, granularityOf, bucketKeys, type Period, type Granularity } from '../domain/period.ts';
import type { AnalyticsRepository, SalesSummary, PaymentMethodTotal, ProductTotal, CustomerTotal } from './ports.ts';

export const TOP_LIMIT = 10;

export interface TimelinePoint {
  /** YYYY-MM-DD (daily) or YYYY-MM (monthly) */
  key: string;
  sale_count: number;
  revenue_cents: number;
}

export type SummaryWithTicket = SalesSummary & { average_ticket_cents: number };

export interface Analytics {
  period: Period;
  previous_period: Period;
  summary: SummaryWithTicket;
  previous_summary: SummaryWithTicket;
  timeline: { granularity: Granularity; points: TimelinePoint[] };
  /** Seven entries, Sunday (0) to Saturday (6). */
  by_weekday: { weekday: number; sale_count: number; revenue_cents: number }[];
  by_payment_method: PaymentMethodTotal[];
  top_products: ProductTotal[];
  top_customers: (CustomerTotal & { average_ticket_cents: number })[];
}

/** Ticket médio in cents (0 when there are no sales). */
const averageTicket = ({ revenue_cents, sale_count }: { revenue_cents: number; sale_count: number }): number => (sale_count ? Math.round(revenue_cents / sale_count) : 0);

/** Sales analytics for a period, with the previous period of the same length for comparison. */
export function createAnalyticsService({ analyticsRepository: repo }: { analyticsRepository: AnalyticsRepository }) {
  async function summaryOf(period: Period): Promise<SummaryWithTicket> {
    const s = await repo.summary(period);
    return { ...s, average_ticket_cents: averageTicket(s) };
  }

  /** Daily rows folded into the period's buckets (day or month), zero-filled. */
  async function timeline(period: Period): Promise<Analytics['timeline']> {
    const granularity = granularityOf(period);
    const keyOf = granularity === 'day' ? (day: string) => day : (day: string) => day.slice(0, 7);
    const buckets = new Map<string, TimelinePoint>(
      bucketKeys(period, granularity).map((key) => [key, { key, sale_count: 0, revenue_cents: 0 }]));
    for (const row of await repo.revenueByDay(period)) {
      const bucket = buckets.get(keyOf(row.day));
      if (!bucket) continue;
      bucket.sale_count += row.sale_count;
      bucket.revenue_cents += row.revenue_cents;
    }
    return { granularity, points: [...buckets.values()] };
  }

  /** Always seven entries, Sunday (0) to Saturday (6). */
  async function weekdays(period: Period): Promise<Analytics['by_weekday']> {
    const rows = new Map((await repo.byWeekday(period)).map((r) => [r.weekday, r]));
    return Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      sale_count: rows.get(weekday)?.sale_count ?? 0,
      revenue_cents: rows.get(weekday)?.revenue_cents ?? 0,
    }));
  }

  return {
    /** Inclusive dates (YYYY-MM-DD), as received (validated here). */
    async getAnalytics({ from, to }: { from: unknown; to: unknown }): Promise<Analytics> {
      const period = createPeriod(from, to);
      const previous = previousPeriod(period);
      // Independent queries: run them together (each one is a round trip to Turso).
      const [summary, previousSummary, line, byWeekday, byPaymentMethod, topProducts, topCustomers] = await Promise.all([
        summaryOf(period), summaryOf(previous), timeline(period), weekdays(period),
        repo.byPaymentMethod(period), repo.topProducts(period, TOP_LIMIT), repo.topCustomers(period, TOP_LIMIT),
      ]);
      return {
        period,
        previous_period: previous,
        summary,
        previous_summary: previousSummary,
        timeline: line,
        by_weekday: byWeekday,
        by_payment_method: byPaymentMethod,
        top_products: topProducts,
        top_customers: topCustomers.map((c) => ({ ...c, average_ticket_cents: averageTicket(c) })),
      };
    },
  };
}

export type AnalyticsService = ReturnType<typeof createAnalyticsService>;
