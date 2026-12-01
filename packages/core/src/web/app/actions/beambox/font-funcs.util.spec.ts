jest.mock('@core/helpers/fonts/fontHelper', () => ({}));
jest.mock('@core/helpers/is-web', () => () => false);

import { getGlyphCharRanges, memoize } from './font-funcs.util';

const glyphs = (...codePointGroups: number[][]) => codePointGroups.map((codePoints) => ({ codePoints }));

describe('getGlyphCharRanges', () => {
  it('should map one glyph per character', () => {
    expect(getGlyphCharRanges(glyphs([0x627], [0x62a], [0x628]))).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  // 'اتبلبان' in Mishafi shapes to 5 glyphs: teh+beh and lam+beh become ligatures
  it('should span every character of a ligature', () => {
    expect(getGlyphCharRanges(glyphs([0x627], [0x62a, 0x628], [0x644, 0x628], [0x627], [0x646]))).toEqual([
      [0, 0],
      [1, 2],
      [3, 4],
      [5, 5],
      [6, 6],
    ]);
  });

  it('should keep a mark glyph on the cluster it decorates', () => {
    expect(getGlyphCharRanges(glyphs([0x62a], [], [0x628]))).toEqual([
      [0, 0],
      [0, 0],
      [1, 1],
    ]);
  });

  it('should count a surrogate pair as two characters', () => {
    expect(getGlyphCharRanges(glyphs([0x1f600], [0x41]))).toEqual([
      [0, 1],
      [2, 2],
    ]);
  });
});

describe('memoize', () => {
  it('computes once per argument', () => {
    const fn = jest.fn((family: string) => [family]);
    const memoized = memoize(fn);

    expect(memoized('A')).toBe(memoized('A'));
    memoized('B');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('caches empty results too, until cleared', () => {
    // A family looked up before its font arrived: the empty answer must not outlive a font-list change.
    let known: string[] = [];
    const memoized = memoize((family: string) => known.filter((f) => f === family));

    expect(memoized('Catalog Test Sans')).toEqual([]);
    known = ['Catalog Test Sans'];
    expect(memoized('Catalog Test Sans')).toEqual([]);
    memoized.clear();
    expect(memoized('Catalog Test Sans')).toEqual(['Catalog Test Sans']);
  });
});
