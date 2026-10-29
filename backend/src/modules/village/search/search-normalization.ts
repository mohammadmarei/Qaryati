/**
 * Normalisation for village name search (ADR-0003, "Arabic search needs normalisation").
 *
 * MySQL collations do not ignore Arabic diacritics in LIKE or FULLTEXT, and never unify alef forms,
 * so `بتير` would not find `بِتّير` and `ارطاس` would not find `أرطاس`. Both the stored
 * `village.search_text` column and the user's search term go through the same rules:
 * lowercase, diacritics (harakat, shadda, sukun, dagger alef) and tatweel removed,
 * alef forms unified to bare alef, whitespace collapsed.
 *
 * The same character map is applied in TypeScript (to the search term) and in SQL (to fill the column),
 * so the two can never drift apart.
 */

/** Characters that are removed: U+064B–U+0652 (tanween, harakat, shadda, sukun), U+0670 (dagger alef), U+0640 (tatweel). */
const REMOVED = [
  'ً', 'ٌ', 'ٍ', 'َ', 'ُ', 'ِ', 'ّ', 'ْ', 'ٰ', 'ـ',
];

/** أ إ آ ٱ are all written as bare alef ا. */
const REPLACED: [string, string][] = [
  ['أ', 'ا'],
  ['إ', 'ا'],
  ['آ', 'ا'],
  ['ٱ', 'ا'],
];

const REMOVED_PATTERN = new RegExp(`[${REMOVED.join('')}]`, 'g');

export function normalizeForSearch(value: string): string {
  let text = value.toLowerCase().replace(REMOVED_PATTERN, '');
  for (const [from, to] of REPLACED) text = text.split(from).join(to);
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * The same normalisation as an SQL expression around `expression` (a column or a CONCAT_WS),
 * built from nested REPLACE calls. Only fixed characters from the lists above are inlined;
 * no user input ever reaches this string.
 */
export function sqlNormalizeForSearch(expression: string): string {
  let sql = `LOWER(${expression})`;
  for (const ch of REMOVED) sql = `REPLACE(${sql}, '${ch}', '')`;
  for (const [from, to] of REPLACED) sql = `REPLACE(${sql}, '${from}', '${to}')`;
  return sql;
}

/** The `ngram` parser indexes 2-character tokens, so a shorter word can never match (ADR-0003). */
export const MIN_SEARCH_WORD_LENGTH = 2;

/**
 * Turns the user's text into a FULLTEXT BOOLEAN MODE query: every word must appear (`+`), each as a
 * phrase (`"…"`) so its ngrams must be adjacent, which makes it a substring match (`لفت` finds `لفتا`).
 * Operator characters are stripped, so user input cannot change the query's meaning; the result is
 * still passed as a bound parameter. Returns `null` when no word is long enough to search.
 */
export function toFulltextQuery(search: string): string | null {
  const words = normalizeForSearch(search.replace(/["+\-<>()~*@]/g, ' '))
    .split(' ')
    .filter((w) => [...w].length >= MIN_SEARCH_WORD_LENGTH);
  if (words.length === 0) return null;
  return words.map((w) => `+"${w}"`).join(' ');
}
