const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 -> "R$ 1.234,56" (plain spaces, safe for standard PDF fonts). */
export function formatBRL(cents: number): string {
  return brlFormatter.format(cents / 100).replace(/\s/g, ' ');
}

/** "2026-12-06" -> "06/12/2026" (no time zone conversion). */
export function formatDate(iso: string): string {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-12-06" -> "6 de dezembro de 2026" */
export function formatLongDate(iso: string): string {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${d} de ${MONTHS_PT[m - 1]} de ${y}`;
}

/** Strips accents and special characters for use in a file name. */
export function slug(value: unknown): string {
  return String(value)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40);
}
