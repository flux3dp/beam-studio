import LangEn from '@core/app/lang/en';

import {
  getBuiltinLocation,
  getSearchMapPaths,
  MainTypes,
  matchCategoryLabels,
  resolveSearchKey,
  SearchExamples,
  SearchKeyMap,
  SearchMap,
} from './element-panel-constants';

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

describe('matchCategoryLabels', () => {
  const labels = LangEn.beambox.elements_panel as unknown as Record<string, string>;

  test('matches a whole label, ignoring case and surrounding spaces', () => {
    expect(matchCategoryLabels('  corner ', labels, MainTypes, 'en')).toEqual([
      { label: 'Corner', mainType: 'decor', subType: 'corner' },
    ]);
  });

  test('a part of a label is no match', () => {
    expect(matchCategoryLabels('Corn', labels, MainTypes, 'en')).toEqual([]);
    expect(matchCategoryLabels('', labels, MainTypes, 'en')).toEqual([]);
  });

  test('a main category only matches when the user can browse it', () => {
    expect(matchCategoryLabels(labels.tools, labels, MainTypes, 'en')).toEqual([]);
    expect(matchCategoryLabels(labels.tools, labels, [...MainTypes, 'tools'], 'en')).toEqual([
      { label: labels.tools, mainType: 'tools' },
    ]);
  });
});

describe('getBuiltinLocation', () => {
  test('numbers an icon within its sub-category', () => {
    expect(getBuiltinLocation('decor/i_corner-3')).toEqual({ index: 3, subType: 'corner' });
  });

  test('every built-in search result has a place in the catalogue, so it gets a name', () => {
    const missing = Object.keys(SearchMap)
      .flatMap((key) => getSearchMapPaths(key) ?? [])
      .filter((path) => !getBuiltinLocation(path));

    expect(missing).toEqual([]);
  });
});
