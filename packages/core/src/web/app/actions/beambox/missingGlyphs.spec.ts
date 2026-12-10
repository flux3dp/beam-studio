const mockGetActiveLang = jest.fn();

jest.mock('@core/helpers/i18n', () => {
  const { default: en } = jest.requireActual('@core/app/lang/en');

  return {
    getActiveLang: () => mockGetActiveLang(),
    lang: en,
  };
});

import {
  checkMissingGlyphs,
  findMissingGlyphs,
  formatMissingChars,
  getDistinctChars,
  getLoadedFontObj,
  getSubstitutePopMessage,
  isMissingGlyphCheckExempt,
} from './missingGlyphs';

// A font with glyphs for ASCII and the listed characters only
const makeFont = (extra = '') => ({
  hasGlyphForCodePoint: (codePoint: number) => codePoint <= 0x7f || extra.includes(String.fromCodePoint(codePoint)),
});

describe('missingGlyphs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetActiveLang.mockReturnValue('en');
  });

  test('getDistinctChars keeps the first occurrence order and drops line breaks', () => {
    expect(getDistinctChars('雷射\u0085雷a\n射b')).toEqual(['雷', '射', 'a', 'b']);
  });

  test('isMissingGlyphCheckExempt', () => {
    expect(isMissingGlyphCheckExempt('Arimo', 'Hello 123!')).toBe(true);
    expect(isMissingGlyphCheckExempt('Arimo', 'Hello 雷射')).toBe(false);
    expect(isMissingGlyphCheckExempt('標楷體', '雷射')).toBe(true);
    expect(isMissingGlyphCheckExempt('華康黑體', '雷射')).toBe(true);
    expect(isMissingGlyphCheckExempt('Adobe Garamond', '雷射')).toBe(true);
  });

  test('findMissingGlyphs lists the characters without a glyph', () => {
    expect(findMissingGlyphs(makeFont('射'), 'Hello 雷射雷')).toEqual(['雷']);
    expect(findMissingGlyphs(makeFont('雷射'), 'Hello 雷射')).toEqual([]);
  });

  test('findMissingGlyphs is inconclusive without a readable font', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(findMissingGlyphs(undefined, '雷')).toBeNull();
    expect(
      findMissingGlyphs(
        {
          hasGlyphForCodePoint: () => {
            throw new Error('broken cmap');
          },
        },
        '雷',
      ),
    ).toBeNull();
  });

  test('checkMissingGlyphs returns null when the font cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const font = { family: 'Arimo', postscriptName: 'Arimo' };

    expect(await checkMissingGlyphs(font, 'Hello 雷射', async () => undefined)).toBeNull();
    expect(
      await checkMissingGlyphs(font, 'Hello 雷射', async () => {
        throw new Error('network');
      }),
    ).toBeNull();
  });

  test('checkMissingGlyphs returns the verified list or nothing for exemptions', async () => {
    const loader = jest.fn(async () => makeFont());

    expect(await checkMissingGlyphs({ family: 'Arimo', postscriptName: 'Arimo' }, 'Hello 雷射', loader)).toEqual([
      '雷',
      '射',
    ]);
    expect(await checkMissingGlyphs({ family: 'Arimo', postscriptName: 'Arimo' }, 'Hello', loader)).toEqual([]);
    expect(await checkMissingGlyphs({ family: '標楷體', postscriptName: 'DFKaiShu' }, '雷射', loader)).toEqual([]);
    expect(await checkMissingGlyphs({ family: 'Arimo', postscriptName: 'Arimo' }, '', loader)).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('formatMissingChars joins up to ten characters with the language separator', () => {
    expect(formatMissingChars(['雷', '射'])).toBe('雷, 射');

    mockGetActiveLang.mockReturnValue('zh-tw');
    expect(formatMissingChars(['雷', '射'])).toBe('雷、射');
  });

  test('formatMissingChars names invisible characters by code point', () => {
    expect(formatMissingChars(['​', '雷'])).toBe('U+200B, 雷');
  });

  test('formatMissingChars truncates after ten characters', () => {
    const chars = Array.from('一二三四五六七八九十甲乙');

    expect(formatMissingChars(chars)).toBe('一, 二, 三, 四, 五, 六, 七, 八, 九, 十 and 2 more');
  });

  test('getSubstitutePopMessage lists the characters and escapes them', () => {
    expect(getSubstitutePopMessage('Noto Sans TC', ['雷', '<'])).toBe(
      "This font can't display 雷, &lt;. Use Noto Sans TC for this text when converting to paths?",
    );
  });

  test('getSubstitutePopMessage keeps the generic message without a verified list', () => {
    const generic =
      'Your text contains characters which are not supported by current font. <br/>Would you like to use <strong>A&amp;B</strong> as substitution?';

    expect(getSubstitutePopMessage('A&B', null)).toBe(generic);
    expect(getSubstitutePopMessage('A&B', [])).toBe(generic);
  });

  describe('getLoadedFontObj never downloads a font', () => {
    const face = makeFont();
    const webFont = { family: 'Arimo', postscriptName: 'Arimo-Regular', style: 'Regular' } as any;
    const localFont = { ...webFont, path: '/fonts/Arimo.ttf' };
    const deps = () => ({
      getCached: jest.fn().mockReturnValue(undefined),
      getInFlight: jest.fn().mockReturnValue(undefined),
      readLocalFont: jest.fn().mockResolvedValue(face),
    });

    test('uses the cached face', async () => {
      const d = deps();

      d.getCached.mockReturnValue(face);
      await expect(getLoadedFontObj(webFont, d)).resolves.toBe(face);
      expect(d.readLocalFont).not.toHaveBeenCalled();
    });

    test('waits for a load already in flight', async () => {
      const d = deps();

      d.getInFlight.mockReturnValue(Promise.resolve(face));
      await expect(getLoadedFontObj(webFont, d)).resolves.toBe(face);
      expect(d.readLocalFont).not.toHaveBeenCalled();
    });

    test('reads a desktop font from this computer', async () => {
      const d = deps();

      await expect(getLoadedFontObj(localFont, d)).resolves.toBe(face);
      expect(d.readLocalFont).toHaveBeenCalledWith(localFont);
    });

    test('is inconclusive for a web font that is not loaded yet, or without a postscript name', async () => {
      const d = deps();

      await expect(getLoadedFontObj(webFont, d)).resolves.toBeUndefined();
      await expect(getLoadedFontObj({ ...localFont, postscriptName: '' }, d)).resolves.toBeUndefined();
      expect(d.readLocalFont).not.toHaveBeenCalled();
    });
  });
});
