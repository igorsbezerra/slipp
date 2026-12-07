const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatBRL = (cents: number): string => brl.format(cents / 100);
export const formatDate = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/');
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
export const centsToInput = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');

/** "1.234,56" | "1234.56" | "R$ 10" -> cents (integer) or NaN. Empty -> 0. */
export function parseBRL(value: unknown): number {
  let s = String(value ?? '').replace(/R\$|\s/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

/** Sale ids are UUIDs; checked before calling the API so a mistyped URL shows "not found" right away. */
export const isUuid = (value: unknown): value is string =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value ?? ''));

/** Local date as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
