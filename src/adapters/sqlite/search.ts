// Text search in SQL that ignores case and accents. SQLite's LIKE only folds ASCII letters, so the term
// becomes a GLOB pattern with one character class per letter: "zé" -> "*[zZ][eEéèêëÉÈÊË]*".

const ACCENTS: Record<string, string> = {
  a: 'áàâãäÁÀÂÃÄ', e: 'éèêëÉÈÊË', i: 'íìîïÍÌÎÏ', o: 'óòôõöÓÒÔÕÖ', u: 'úùûüÚÙÛÜ', c: 'çÇ', n: 'ñÑ',
};

/** Pattern for `column GLOB :text`. An empty term matches everything. */
export function textPattern(term: string): string {
  const letters = [...term.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()];
  const classes = letters.map((c) => {
    if ('*?['.includes(c)) return `[${c}]`; // GLOB wildcards, taken literally
    const upper = c.toUpperCase();
    return upper === c ? c : `[${c}${upper}${ACCENTS[c] ?? ''}]`;
  });
  return `*${classes.join('')}*`;
}

/** SQL expression: the column without document and phone punctuation. */
export const digitsSql = (column: string): string =>
  [...'.-/()+ '].reduce((sql, char) => `replace(${sql}, '${char}', '')`, column);

/** Pattern for `digitsSql(column) GLOB :digits`; null, which matches nothing, unless the term is a (partial) number. */
export function digitsPattern(term: string): string | null {
  const digits = term.replace(/[.\-/()+\s]/g, '');
  return /^\d+$/.test(digits) ? `*${digits}*` : null;
}
