import { SearchMap, toLocaleLower } from '@core/app/constants/element-panel-constants';

import keywordsCa from './ca';
import keywordsCs from './cs';
import keywordsDa from './da';
import keywordsDe from './de';
import keywordsEl from './el';
import keywordsEs from './es';
import keywordsFi from './fi';
import keywordsFr from './fr';
import keywordsId from './id';
import keywordsIt from './it';
import keywordsJa from './ja';
import keywordsKr from './kr';
import keywordsMs from './ms';
import keywordsNl from './nl';
import keywordsNo from './no';
import keywordsPl from './pl';
import keywordsPt from './pt';
import keywordsSe from './se';
import keywordsTh from './th';
import type { ElementSearchKeywords } from './types';
import keywordsVi from './vi';
import keywordsZHCN from './zh-cn';
import keywordsZHTW from './zh-tw';

export type { ElementSearchKeywords } from './types';

/**
 * Elements search keywords per interface language (the language file names in app/lang/), English
 * excepted: its words are the SearchMap keys themselves. Imported statically like the language
 * files; a filled table is a few kilobytes.
 */
export const elementSearchKeywords: Readonly<Record<string, ElementSearchKeywords>> = {
  ca: keywordsCa,
  cs: keywordsCs,
  da: keywordsDa,
  de: keywordsDe,
  el: keywordsEl,
  es: keywordsEs,
  fi: keywordsFi,
  fr: keywordsFr,
  id: keywordsId,
  it: keywordsIt,
  ja: keywordsJa,
  kr: keywordsKr,
  ms: keywordsMs,
  nl: keywordsNl,
  no: keywordsNo,
  pl: keywordsPl,
  pt: keywordsPt,
  se: keywordsSe,
  th: keywordsTh,
  vi: keywordsVi,
  'zh-cn': keywordsZHCN,
  'zh-tw': keywordsZHTW,
};

/** How a typed word and a table word are compared: trimmed, NFC, lower-cased by the language's rules */
export const normalizeSearchWord = (text: string, lang?: string): string =>
  toLocaleLower(text.trim().normalize('NFC'), lang);

const lookups = new Map<string, Map<string, string>>();

/** Localised word -> SearchMap key for one language, built once on first use */
const getLookup = (lang: string): Map<string, string> => {
  let lookup = lookups.get(lang);

  if (!lookup) {
    lookup = new Map();

    Object.entries(elementSearchKeywords[lang] ?? {}).forEach(([key, words]) => {
      words.forEach((word) => {
        const normalized = normalizeSearchWord(word, lang);

        if (normalized && !lookup!.has(normalized)) lookup!.set(normalized, key);
      });
    });
    lookups.set(lang, lookup);
  }

  return lookup;
};

/**
 * The SearchMap key a word typed in the interface language stands for, or undefined when the
 * language's table has no such word. The whole input is one word, as for English keywords.
 */
export const findLocalizedSearchKey = (query: string, lang: string): string | undefined => {
  const key = getLookup(lang).get(normalizeSearchWord(query, lang));

  return key && SearchMap[key] ? key : undefined;
};
