import { isoDate } from './validation.ts';
import { ValidationError } from './errors.ts';

/** Longest period the analytics accept, in days (about 10 years). */
export const MAX_PERIOD_DAYS = 3660;
/** Periods up to this many days are charted per day; longer ones per month. */
export const DAILY_MAX_DAYS = 62;

const DAY_MS = 86_400_000;
const toTime = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const toIso = (time: number): string => new Date(time).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number): string => toIso(toTime(iso) + days * DAY_MS);
export const daysBetween = (from: string, to: string): number => Math.round((toTime(to) - toTime(from)) / DAY_MS) + 1;

/** Inclusive dates (YYYY-MM-DD) and the number of days they span. */
export interface Period {
  from: string;
  to: string;
  days: number;
}

export type Granularity = 'day' | 'month';

/** Validates a period; both ends inclusive. */
export function createPeriod(from: unknown, to: unknown): Period {
  const start = isoDate(from, 'data inicial');
  const end = isoDate(to, 'data final');
  if (start > end) throw new ValidationError('A data inicial deve ser anterior ou igual à data final.');
  const days = daysBetween(start, end);
  if (days > MAX_PERIOD_DAYS) throw new ValidationError(`O período pode ter no máximo ${MAX_PERIOD_DAYS} dias.`);
  return { from: start, to: end, days };
}

/** The period of the same length that ends the day before this one starts, for comparisons. */
export function previousPeriod({ from, days }: Period): Period {
  const to = addDays(from, -1);
  return { from: addDays(to, -(days - 1)), to, days };
}

/** 'day' for short periods, 'month' for long ones. */
export const granularityOf = ({ days }: Period): Granularity => (days <= DAILY_MAX_DAYS ? 'day' : 'month');

/**
 * Every bucket key of the period, in order, so empty days/months still show up as zero.
 * Keys are YYYY-MM-DD (day) or YYYY-MM (month).
 */
export function bucketKeys({ from, to }: Period, granularity: Granularity): string[] {
  const keys: string[] = [];
  if (granularity === 'day') {
    for (let d = from; d <= to; d = addDays(d, 1)) keys.push(d);
    return keys;
  }
  let [y, m] = from.split('-').map(Number);
  const last = to.slice(0, 7);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    keys.push(key);
    if (key >= last) return keys;
    if (++m > 12) { m = 1; y++; }
  }
}
