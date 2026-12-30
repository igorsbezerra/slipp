import { integer, text } from '../domain/validation.ts';

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

/** What a repository needs to read one page. */
export interface PageQuery {
  /** Empty matches everything. */
  search: string;
  limit: number;
  offset: number;
}

export interface PageRows<T> {
  items: T[];
  /** Matching rows across every page. */
  total: number;
}

export interface Page<T> extends PageRows<T> {
  /** 1-based. */
  page: number;
  page_size: number;
}

/** Raw page request, as received (validated here). */
export interface PageInput {
  page?: unknown;
  pageSize?: unknown;
  search?: unknown;
}

/**
 * Reads one page. A page past the end gives the last one instead
 * (e.g. after deleting the only row of the last page).
 */
export async function findPage<T>(
  { page, pageSize, search }: PageInput,
  find: (query: PageQuery) => Promise<PageRows<T>>,
): Promise<Page<T>> {
  const number = integer(page ?? 1, 'page', { min: 1, max: 1_000_000 });
  const limit = integer(pageSize ?? DEFAULT_PAGE_SIZE, 'page_size', { min: 1, max: MAX_PAGE_SIZE });
  const term = text(search, 'q', { max: 200 });
  const read = async (n: number): Promise<Page<T>> =>
    ({ ...await find({ search: term, limit, offset: (n - 1) * limit }), page: n, page_size: limit });

  const result = await read(number);
  const last = Math.max(1, Math.ceil(result.total / limit));
  return number > last ? read(last) : result;
}
