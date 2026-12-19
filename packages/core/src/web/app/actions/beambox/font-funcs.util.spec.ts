import { displayedCharacters } from './font-funcs.util';
jest.mock('@core/helpers/fonts/fontHelper', () => ({}));
jest.mock('@core/helpers/is-web', () => () => false);

import { getGlyphCharRanges, memoize, pickFontDisplayName } from './font-funcs.util';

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

describe('pickFontDisplayName', () => {
  const lookUp = jest.fn();

  beforeEach(() => lookUp.mockReset());

  it('reuses the stored name of an installed font without looking it up', () => {
    const installed = { family: 'Noto Sans', path: '/fonts/NotoSans.ttf', postscriptName: 'NotoSans' } as any;

    expect(pickFontDisplayName(installed, '思源黑體', lookUp)).toBe('思源黑體');
    expect(lookUp).not.toHaveBeenCalled();
  });

  it('looks up an installed font with no stored name', () => {
    lookUp.mockReturnValue('思源黑體');
    expect(pickFontDisplayName({ family: 'Noto Sans', path: '/x.ttf' } as any, undefined, lookUp)).toBe('思源黑體');
  });

  it('ignores a stored name for a web font, so catalog renames show', () => {
    lookUp.mockReturnValue('新展示名');
    expect(pickFontDisplayName({ family: 'Catalog Test Sans' } as any, '舊展示名', lookUp)).toBe('新展示名');
  });

  it('falls back to the family when the lookup has no name', () => {
    lookUp.mockReturnValue(undefined);
    expect(pickFontDisplayName({ family: 'Catalog Test Sans' } as any, undefined, lookUp)).toBe('Catalog Test Sans');
  });
});

describe('displayed SVG characters', () => {
  test.each([
    ['  He   llo  ', 6, 'none', 'He llo'],
    [' H  i ', 6, 'none', ' H  i '],
    ['Hi ', 3, 'uppercase', 'HI '],
    ['AB\tC', 4, 'lowercase', 'ab\tc'],
  ] as const)('matches the visible glyphs of %s', (raw, count, transform, expected) => {
    expect(displayedCharacters(raw, count, transform)).toBe(expected);
  });
});
