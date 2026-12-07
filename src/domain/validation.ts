import { ValidationError } from './errors.ts';

/** Raw input from outside (an HTTP body, a query string): any shape, validated before use. */
export type Input = Record<string, unknown>;

/** Reads a field of an unknown value as raw input (missing or non-object values give undefined). */
export function field(input: unknown, key: string): unknown {
  return input !== null && typeof input === 'object' ? (input as Input)[key] : undefined;
}

export function text(value: unknown, fieldName: string, { required = false, max = 500 } = {}): string {
  const v = value == null ? '' : String(value).trim();
  if (required && !v) throw new ValidationError(`O campo "${fieldName}" é obrigatório.`);
  if (v.length > max) throw new ValidationError(`O campo "${fieldName}" deve ter no máximo ${max} caracteres.`);
  return v;
}

export function integer(value: unknown, fieldName: string, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(`O campo "${fieldName}" deve ser um número inteiro entre ${min} e ${max}.`);
  }
  return n;
}

/** A calendar date as YYYY-MM-DD. */
export function isoDate(value: unknown, fieldName: string): string {
  const v = String(value ?? '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!m || !d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) {
    throw new ValidationError(`O campo "${fieldName}" deve ser uma data válida (AAAA-MM-DD).`);
  }
  return v;
}
