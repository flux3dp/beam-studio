import type { WebFont } from '@core/interfaces/IFont';

import {
  getFontCatalog,
  getFontDisplayName,
  inFontCategory,
  matchesFontName,
  moodGroup,
  moods,
  TRADITIONAL,
} from './fontCatalog';
import data from './fontCatalog.generated.json';
import type { GoogleFontItem } from './googleFontsApiCache';

const google = (family: string, subsets = ['latin']): GoogleFontItem =>
  ({ category: 'sans-serif', family, subsets, variants: ['regular'] }) as GoogleFontItem;
const beam = (family: string, style = 'Regular'): WebFont => ({
  family,
  italic: false,
  postscriptName: family,
  style,
  supportLangs: ['zh-tw'],
  weight: 400,
});

describe('font catalog', () => {
  it('adds the 68 verified Hant families when available and ranks the 51 main editions first', () => {
    const feed = data.hant.map((family) => google(family, ['japanese']));
    const result = getFontCatalog(feed, [], 'zh-tw');

    expect(result).toHaveLength(68);
    expect(result.every((f) => f.subsets.includes(TRADITIONAL))).toBe(true);
    expect(result[0].family).toBe('Noto Sans TC');
    expect(result.slice(0, 51).every((f) => data.order.includes(f.family))).toBe(true);
    expect(result.slice(51).every((f) => !data.order.includes(f.family))).toBe(true);
    expect(feed[0].subsets).toEqual(['japanese']);
  });

  it('only expands the script for known families and includes new explicit matches', () => {
    const result = getFontCatalog([google('New JP', ['japanese']), google('New TC', [TRADITIONAL])], [], 'zh-tw');

    expect(result.map((font) => font.family)).toEqual(['New TC', 'New JP']);
    expect(result[1].subsets).toEqual(['japanese']);
  });

  it('preserves the Google family and excludes duplicate faces, icons and color fonts', () => {
    const feed = [
      google('Huninn'),
      google('Material Icons'),
      { ...google('Color Emoji'), colorCapabilities: ['COLR'] },
    ];
    const fonts = getFontCatalog(
      feed,
      [beam('jf-openhuninn-1.1'), beam('TW-MOE-Std-Kai'), beam('TW-MOE-Std-Kai', 'Bold')],
      'zh-tw',
    );

    expect(fonts).toHaveLength(2);
    expect(fonts[0]).toMatchObject({ displayName: '粉圓', family: 'Huninn' });
    expect(fonts[1]).toMatchObject({ beam: true, displayName: '教育部標準楷書', variants: ['Regular', 'Bold'] });
    expect(inFontCategory(fonts[1], 'calligraphy', 'zh-tw')).toBe(true);
  });

  it('does not use an inaccurate Beam language tag as proof of coverage', () => {
    expect(getFontCatalog([], [beam('Mushin')], 'zh-tw')[0].subsets).not.toContain(TRADITIONAL);
  });

  it('looks up canonical names, reviewed Chinese names and Japanese aliases in all locales', () => {
    expect(getFontDisplayName('Klee One', 'zh-tw')).toBe('Klee 手寫楷體');
    expect(getFontDisplayName('Klee One', 'ja')).toBe('クレー One');
    expect(getFontDisplayName('Klee One', 'en')).toBeUndefined();
    expect(getFontDisplayName('Unknown', 'zh-tw')).toBeUndefined();
    for (const query of ['kleeone', 'KLEE ONE', '手寫楷體', 'クレー']) {
      expect(matchesFontName('Klee One', query)).toBe(true);
    }
    expect(matchesFontName('Klee One', '粉圓')).toBe(false);
  });

  it.each([
    ['Huninn', 'rounded'],
    ['Noto Sans TC', 'hei'],
    ['Noto Serif TC', 'ming'],
    ['Iansui', 'calligraphy'],
    ['Yuji Syuku', 'calligraphy'],
  ])('classifies %s as %s', (family, tag) => {
    expect(inFontCategory(google(family), tag, 'zh-tw')).toBe(true);
  });

  it('preserves mood tags and applies locale-specific groupings', () => {
    expect(moods).toHaveLength(18);
    expect(moods.filter((mood) => moodGroup(mood, 'zh-tw') === mood)).toHaveLength(16);
    expect(inFontCategory(google('Lobster'), 'cute', 'en')).toBe(false);
    expect(inFontCategory(google('Lobster'), 'cute', 'zh-tw')).toBe(true);
    expect(inFontCategory(google('Lobster'), 'cute', 'ja')).toBe(true);
    expect(inFontCategory(google('Shadows Into Light'), 'happy', 'zh-tw')).toBe(true);
    expect(inFontCategory(google('Shadows Into Light'), 'happy', 'en')).toBe(false);
  });
});
