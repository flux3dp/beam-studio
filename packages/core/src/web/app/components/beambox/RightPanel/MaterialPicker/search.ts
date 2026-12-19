/**
 * Text matching for the material picker and the searchable preset list: Unicode-normalised,
 * case-folded, whitespace-trimmed, and "3 mm" reads the same as "3mm". Quote and prime marks are
 * dropped so `1/8"` finds the curated `1/8″` label.
 */
export const normalizeSearchText = (text: string): string =>
  text
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/["'`′-‷]/g, '')
    .replace(/·/g, ' ')
    .replace(/(\d)\s+(?=mm\b|in\b)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** The query's terms; every one has to be found in the same entry. */
export const getSearchTerms = (query: string): string[] => normalizeSearchText(query).split(' ').filter(Boolean);

/** `haystack` must already be normalised (normalizeSearchText). An empty query matches everything. */
export const matchesTerms = (haystack: string, terms: string[]): boolean =>
  terms.every((term) => haystack.includes(term));

/** One normalised haystack out of every searchable text of an entry. */
export const buildHaystack = (parts: Array<false | null | string | undefined>): string =>
  normalizeSearchText(parts.filter(Boolean).join(' '));
