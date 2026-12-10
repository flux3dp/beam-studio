import { resolveSearchKey, SearchMap } from '@core/app/constants/element-panel-constants';
import { DEFAULT_LANG, langs } from '@core/app/lang';

import { elementSearchKeywords, findLocalizedSearchKey, normalizeSearchWord } from '.';

// Validates every keyword table; run it after filling or editing one.
describe('elementSearchKeywords tables', () => {
  test('every interface language except English has a table, and nothing else does', () => {
    const expected = Object.keys(langs).filter((lang) => lang !== DEFAULT_LANG);

    expect(Object.keys(elementSearchKeywords).sort()).toEqual(expected.sort());
  });

  describe.each(Object.entries(elementSearchKeywords))('%s', (lang, table) => {
    test('every key is a SearchMap key with at least one word', () => {
      Object.entries(table).forEach(([key, words]) => {
        expect({ key, known: !!SearchMap[key] }).toEqual({ key, known: true });
        expect({ key, words: words.length > 0 }).toEqual({ key, words: true });
      });
    });

    test('every word is non-empty, trimmed, NFC and lower-cased', () => {
      Object.values(table)
        .flat()
        .forEach((word) => {
          expect(word).not.toBe('');
          expect(word).toBe(normalizeSearchWord(word, lang));
        });
    });

    test('no word stands for two keys', () => {
      const owners = new Map<string, string[]>();

      Object.entries(table).forEach(([key, words]) => {
        words.forEach((word) => owners.set(word, [...(owners.get(word) ?? []), key]));
      });

      const shared = [...owners].filter(([, keys]) => keys.length > 1);

      expect(shared).toEqual([]);
    });

    test('no word is an English keyword for another key, which would win over it', () => {
      const shadowed = Object.entries(table).flatMap(([key, words]) =>
        words
          .filter((word) => {
            const englishKey = resolveSearchKey(word);

            return !!SearchMap[englishKey] && englishKey !== key;
          })
          .map((word) => `${word} -> ${key}`),
      );

      expect(shadowed).toEqual([]);
    });
  });

  test.each(['zh-tw', 'zh-cn'])('%s covers every SearchMap key', (lang) => {
    const missing = Object.keys(SearchMap).filter((key) => !elementSearchKeywords[lang][key]?.length);

    expect(missing).toEqual([]);
  });
});

describe('findLocalizedSearchKey', () => {
  test.each([
    ['花', 'flower'],
    ['貓咪', 'cat'],
    ['耶誕', 'christmas'],
    ['紅鶴', 'crane'],
    ['蝸牛', 'shell'],
  ])('zh-tw "%s" stands for "%s"', (word, key) => {
    expect(findLocalizedSearchKey(word, 'zh-tw')).toBe(key);
  });

  test('zh-cn uses its own table', () => {
    expect(findLocalizedSearchKey('猫咪', 'zh-cn')).toBe('cat');
    expect(findLocalizedSearchKey('貓咪', 'zh-cn')).toBeUndefined();
  });

  test('spaces around the word and letter case do not matter', () => {
    expect(findLocalizedSearchKey('  花  ', 'zh-tw')).toBe('flower');
    expect(findLocalizedSearchKey('V形', 'zh-tw')).toBe('chevron');
  });

  test('a word outside the table, an empty table and English find nothing', () => {
    expect(findLocalizedSearchKey('量子', 'zh-tw')).toBeUndefined();
    expect(findLocalizedSearchKey('花 貓', 'zh-tw')).toBeUndefined();
    expect(findLocalizedSearchKey('花', 'ja')).toBeUndefined();
    expect(findLocalizedSearchKey('flower', 'en')).toBeUndefined();
  });
});

describe('normalizeSearchWord', () => {
  test('trims, composes and lower-cases', () => {
    expect(normalizeSearchWord('  ÉTOILE ', 'fr')).toBe('étoile');
  });
});
