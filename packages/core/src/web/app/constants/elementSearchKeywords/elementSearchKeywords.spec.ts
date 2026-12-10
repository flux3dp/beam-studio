import { resolveSearchKey, SearchMap } from '@core/app/constants/element-panel-constants';
import { DEFAULT_LANG, langs } from '@core/app/lang';

import { elementSearchKeywords, findLocalizedSearchKey, normalizeSearchWord } from '.';

// A table word wins over an English keyword that means something else (ElementPanelContext), so a word
// that is also an English keyword for another key changes what that English word finds in that language.
// That is right when the word is the everyday one (French "chat" is a cat, not a speech bubble) and a
// mistake otherwise, so each one is listed here: `word -> key`, per language.
const INTENDED_OVERRIDES: Record<string, string[]> = {
  cs: ['ram -> frame'],
  da: ['sky -> cloud'],
  fr: ['chat -> cat', 'chats -> cat'],
  nl: ['beer -> bear'],
  no: ['sky -> cloud'],
  pl: ['paw -> peacock'],
  se: ['ram -> frame'],
};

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

    test('a word that is also an English keyword for another key is a listed, intended override', () => {
      const overriding = Object.entries(table).flatMap(([key, words]) =>
        words
          .filter((word) => {
            const englishKey = resolveSearchKey(word);

            return !!SearchMap[englishKey] && englishKey !== key;
          })
          .map((word) => `${word} -> ${key}`),
      );

      expect(overriding.sort()).toEqual([...(INTENDED_OVERRIDES[lang] ?? [])].sort());
    });
  });

  test.each(Object.keys(elementSearchKeywords))('%s covers every SearchMap key', (lang) => {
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

  test('other languages use their own words, including the ones that are English keywords for something else', () => {
    expect(findLocalizedSearchKey('花', 'ja')).toBe('flower');
    expect(findLocalizedSearchKey('Katze', 'de')).toBe('cat');
    expect(findLocalizedSearchKey('chat', 'fr')).toBe('cat');
    expect(findLocalizedSearchKey('beer', 'nl')).toBe('bear');
  });

  test('spaces around the word and letter case do not matter', () => {
    expect(findLocalizedSearchKey('  花  ', 'zh-tw')).toBe('flower');
    expect(findLocalizedSearchKey('V形', 'zh-tw')).toBe('chevron');
  });

  test('a word outside the table, an empty table and English find nothing', () => {
    expect(findLocalizedSearchKey('量子', 'zh-tw')).toBeUndefined();
    expect(findLocalizedSearchKey('花 貓', 'zh-tw')).toBeUndefined();
    expect(findLocalizedSearchKey('花', 'de')).toBeUndefined();
    expect(findLocalizedSearchKey('flower', 'en')).toBeUndefined();
  });
});

describe('normalizeSearchWord', () => {
  test('trims, composes and lower-cases', () => {
    expect(normalizeSearchWord('  ÉTOILE ', 'fr')).toBe('étoile');
  });
});
