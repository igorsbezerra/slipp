import type { PageInput } from '../../application/pagination.ts';
import { NotFoundError } from '../../domain/errors.ts';
import { isUuid } from '../../shared/uuid.ts';

/** ?page=, ?page_size= and ?q= of a list route; undefined without ?page=, which asks for the whole list. */
export function pageInput(query: Record<string, unknown>): PageInput | undefined {
  return query.page === undefined ? undefined : { page: query.page, pageSize: query.page_size, search: query.q };
}

/** Parses a route :id. A malformed id can never match a record, so it is a 404. */
export function parseId(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new NotFoundError('Identificador inválido.');
  return n;
}

/** Parses a sale's public :id (UUID). Anything else can never match a sale, so it is a 404. */
export function parseUuid(value: string): string {
  if (!isUuid(value)) throw new NotFoundError('Identificador inválido.');
  return value.toLowerCase();
}
