/**
 * Text helpers for searching names in memory and in SQL alike: any case, accents ignored,
 * LIKE wildcards taken literally.
 */

/** Lower case without accents, as the Exam directory compares ("Prométric" is "prometric"). */
export function normalise(text: string): string {
  return text
    .toLocaleLowerCase('en-GB')
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');
}

/** `%`, `_` and `\` match themselves in LIKE, so the words are searched as typed. */
export function likeContains(word: string): string {
  return `%${word.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

/**
 * Accented letters Postgres folds with `translate` (the `unaccent` extension isn't
 * installed): the same letters `normalise` strips accents from, each to one plain letter.
 */
export const ACCENTED =
  'àáâãäåāăąçćĉċčďèéêëēĕėęěĝğġģĥìíîïĩīĭįĵķĺļľñńņňòóôõöōŏőŕŗřśŝşšţťùúûüũūŭůűųŵýÿŷźżž';
export const UNACCENTED = [...ACCENTED].map((letter) => normalise(letter)).join('');
