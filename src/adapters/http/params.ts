import { NotFoundError } from '../../domain/errors.ts';
import { isUuid } from '../../shared/uuid.ts';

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
