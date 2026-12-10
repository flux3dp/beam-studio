import langEn from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

type LangTree = { [key: string]: LangTree | string };

const lookups = new WeakMap<ILang, Map<string, string>>();

const collect = (active: LangTree | undefined, english: LangTree | undefined, out: Map<string, string>): void => {
  if (!active || !english) return;

  for (const [key, value] of Object.entries(active)) {
    const englishValue = english[key];

    if (typeof value === 'string') {
      if (typeof englishValue === 'string' && !out.has(value)) out.set(value, englishValue);
    } else if (typeof englishValue === 'object') {
      collect(value, englishValue, out);
    }
  }
};

/**
 * The English text of a label shown in another language, found by where the label sits in the
 * language file, so "preview speed" also finds 相機預覽移動速度. Menu labels are looked up first,
 * since the same words can appear elsewhere with another English text. Undefined for text that is
 * not in the language files (machine names, composed labels).
 */
export const getEnglishLabel = (lang: ILang, label: string): string | undefined => {
  let lookup = lookups.get(lang);

  if (!lookup) {
    lookup = new Map();
    collect(lang.topbar.menu as unknown as LangTree, langEn.topbar.menu as unknown as LangTree, lookup);
    collect(lang as unknown as LangTree, langEn as unknown as LangTree, lookup);
    lookups.set(lang, lookup);
  }

  return lookup.get(label);
};
