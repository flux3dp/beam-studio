import { buildHaystack, getSearchTerms, matchesTerms, normalizeSearchText } from './search';

describe('material picker search', () => {
  test('trims, case-folds and normalises Unicode', () => {
    expect(normalizeSearchText('  Wood   -  3mm  CUTTING ')).toBe('wood - 3mm cutting');
    // full-width letters and digits typed with a CJK input method
    expect(normalizeSearchText('ＷＯＯＤ ３mm')).toBe('wood 3mm');
  });

  test('reads "3 mm" as "3mm" and drops quote marks', () => {
    expect(getSearchTerms('3 mm')).toEqual(['3mm']);
    expect(getSearchTerms('wood 3 MM')).toEqual(['wood', '3mm']);
    expect(normalizeSearchText('1/8″')).toBe('1/8');
    expect(normalizeSearchText('1/8"')).toBe('1/8');
  });

  test('every term has to be in the same entry', () => {
    const haystack = buildHaystack(['Wood', 'Wood - 3mm Cutting', 'Cutting', '3mm', '1/8″']);

    expect(matchesTerms(haystack, getSearchTerms('Wood 3 mm · Cutting'))).toBe(true);
    expect(matchesTerms(haystack, getSearchTerms('wood 3 mm'))).toBe(true);
    expect(matchesTerms(haystack, getSearchTerms('1/8" cutting'))).toBe(true);
    expect(matchesTerms(haystack, getSearchTerms('wood 5mm'))).toBe(false);
    expect(matchesTerms(haystack, getSearchTerms(''))).toBe(true);
  });

  test('matches Traditional Chinese labels', () => {
    const haystack = buildHaystack(['木材', '木材 - 3mm 切割', '切割', '3mm']);

    expect(matchesTerms(haystack, getSearchTerms('木材'))).toBe(true);
    expect(matchesTerms(haystack, getSearchTerms('木材 3 mm'))).toBe(true);
    expect(matchesTerms(haystack, getSearchTerms('壓克力'))).toBe(false);
  });
});
