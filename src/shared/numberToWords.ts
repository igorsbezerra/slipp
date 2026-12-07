// Spells out numbers and BRL amounts in Portuguese (used on the receipt).

const UNITS = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos',
  'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const SCALES: ([string, string] | null)[] = [
  null,
  ['mil', 'mil'],
  ['milhão', 'milhões'],
  ['bilhão', 'bilhões'],
  ['trilhão', 'trilhões'],
];

/** Spells out a number from 1 to 999. */
function group(n: number): string {
  if (n === 100) return 'cem';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest > 0 && rest < 20) {
    parts.push(UNITS[rest]);
  } else if (rest >= 20) {
    parts.push(TENS[Math.floor(rest / 10)]);
    if (rest % 10) parts.push(UNITS[rest % 10]);
  }
  return parts.join(' e ');
}

/** Spells out a non-negative integer (up to trillions). */
export function integerToWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Invalid number');
  if (n === 0) return 'zero';

  const groups: number[] = [];
  for (let rest = n; rest > 0; rest = Math.floor(rest / 1000)) groups.push(rest % 1000);
  if (groups.length > SCALES.length) throw new RangeError('Number too large');

  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    let words: string;
    if (i === 0) words = group(g);
    else if (i === 1) words = g === 1 ? 'mil' : `${group(g)} mil`;
    else words = `${group(g)} ${SCALES[i]![g === 1 ? 0 : 1]}`;
    parts.push({ words, value: g });
  }

  // Portuguese "e" rule between groups: "e" goes before the last group when it is
  // below 100 or a round hundred (e.g. "mil e duzentos", "mil e cinquenta").
  return parts.reduce((acc, part, idx) => {
    if (idx === 0) return part.words;
    const isLast = idx === parts.length - 1;
    const useE = isLast && (part.value < 100 || part.value % 100 === 0);
    return `${acc}${useE ? ' e ' : ' '}${part.words}`;
  }, '');
}

/** 123456 (cents) -> "mil duzentos e trinta e quatro reais e cinquenta e seis centavos" */
export function amountToWords(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError('Invalid amount');
  const reais = Math.floor(cents / 100);
  const centavos = cents % 100;

  if (reais === 0 && centavos === 0) return 'zero real';

  const parts = [];
  if (reais > 0) {
    const roundMillions = reais >= 1_000_000 && reais % 1_000_000 === 0;
    const currency = reais === 1 ? 'real' : 'reais';
    parts.push(`${integerToWords(reais)}${roundMillions ? ' de' : ''} ${currency}`);
  }
  if (centavos > 0) {
    parts.push(`${integerToWords(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`);
  }
  return parts.join(' e ');
}
