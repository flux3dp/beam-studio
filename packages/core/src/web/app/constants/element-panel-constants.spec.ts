import { resolveSearchKey, SearchExamples, SearchKeyMap, SearchMap } from './element-panel-constants';

describe('SearchKeyMap', () => {
  // categories that only exist in the Noun Project, searched when signed in
  const accountOnlyTargets = ['people'];

  test.each(Object.entries(SearchKeyMap))('"%s" redirects to a built-in search key', (_, target) => {
    if (accountOnlyTargets.includes(target)) return;

    expect(SearchMap[target]).toBeDefined();
  });
});

describe('resolveSearchKey', () => {
  test.each([
    ['flowers', 'flower'],
    ['cats', 'cat'],
    ['hearts', 'heart'],
    ['stars', 'star'],
    ['foxes', 'fox'],
    ['parties', 'party'],
    ['kitties', 'kitty'],
    ['balloons', 'balloon'],
    ['ballon', 'balloon'],
    ['decorations', 'decoration'],
    ['Flowers', 'flower'],
    ['decoration', 'decoration'],
    ['elements', 'elements'],
  ])('"%s" resolves to "%s"', (term, key) => {
    expect(resolveSearchKey(term)).toBe(key);
    expect(SearchMap[key]).toBeDefined();
  });

  test.each(Object.keys(SearchMap))('the search key "%s" stays itself', (key) => {
    expect(resolveSearchKey(key)).toBe(SearchKeyMap[key] && SearchMap[SearchKeyMap[key]] ? SearchKeyMap[key] : key);
  });

  test('a word that is no key stays as typed, lower-cased', () => {
    expect(resolveSearchKey('Cactus')).toBe('cactus');
    expect(resolveSearchKey('school building')).toBe('school building');
  });

  test.each(SearchExamples.builtin)('the example "%s" resolves to a search key', (term) => {
    expect(SearchMap[resolveSearchKey(term)]).toBeDefined();
  });
});
