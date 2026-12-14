import type { WebFont } from '@core/interfaces/IFont';

import data from './fontCatalog.generated.json';
import type { GoogleFontItem } from './googleFontsApiCache';

// Regenerate with tools/sync-font-catalog.mjs. The snapshot enriches available families only.
const normalize = (value: string) => value.toLowerCase().replace(/[\s_-]/g, '');
const nameMap = (names: Record<string, string>) =>
  new Map(Object.entries(names).map(([family, name]) => [normalize(family), name]));
const chinese = nameMap(data.zh);
const japanese = nameMap(data.ja);
const hant = new Set(data.hant.map(normalize));
const excluded = new Set(data.beamExcluded.map(normalize));
const rank = new Map(data.order.map((family, index) => [normalize(family), index]));
const tags = new Map<string, Set<string>>();

for (const [tag, families] of Object.entries(data.tags)) tags.set(tag, new Set(families.map(normalize)));

export const getFontDisplayName = (family: string, locale: string): string | undefined => {
  if (locale.startsWith('zh')) return chinese.get(normalize(family));

  if (locale.startsWith('ja')) return japanese.get(normalize(family));

  return undefined;
};

export const matchesFontName = (family: string, query: string): boolean => {
  const key = normalize(family);
  const input = normalize(query);

  return (
    key.includes(input) || [chinese.get(key), japanese.get(key)].some((name) => name && normalize(name).includes(input))
  );
};

export const TRADITIONAL = 'chinese-traditional';

export type CatalogFont = Pick<GoogleFontItem, 'category' | 'family' | 'subsets' | 'variants'> & {
  beam?: boolean;
  displayName?: string;
};

const beamSubsets: Record<string, string> = {
  en: 'latin',
  ja: 'japanese',
  kr: 'korean',
  'zh-cn': 'chinese-simplified',
  'zh-tw': TRADITIONAL,
};

export const getFontCatalog = (google: GoogleFontItem[], beam: WebFont[], locale: string): CatalogFont[] => {
  const families = new Map<string, CatalogFont>();

  for (const { category, colorCapabilities, family, subsets, variants } of google) {
    if (colorCapabilities?.length || /icons/i.test(family)) continue;

    const key = normalize(family);
    const addHant = hant.has(key) && !subsets.includes(TRADITIONAL);

    families.set(key, {
      category,
      displayName: getFontDisplayName(family, locale),
      family,
      subsets: addHant ? [...subsets, TRADITIONAL] : subsets,
      variants,
    });
  }

  for (const { family, style, supportLangs = [] } of beam) {
    const key = normalize(family);

    if (family === 'jf-openhuninn-1.1' && families.has('huninn')) continue;

    const existing = families.get(key);

    if (existing) {
      if (existing.beam) existing.variants.push(style);

      continue;
    }

    const subsets = supportLangs
      .map((lang) => beamSubsets[lang])
      .filter((subset) => subset && (subset !== TRADITIONAL || !excluded.has(key)));

    families.set(key, {
      beam: true,
      category: '',
      displayName: getFontDisplayName(family, locale),
      family,
      subsets,
      variants: [style],
    });
  }

  const result = [...families.values()];

  if (locale.startsWith('zh')) {
    const priority = (font: CatalogFont) => {
      if (locale === 'zh-cn' && font.subsets.includes('chinese-simplified')) return -1;

      if (!font.subsets.includes(TRADITIONAL)) return rank.size + 1;

      return rank.get(normalize(font.family)) ?? rank.size;
    };

    result.sort((a, b) => priority(a) - priority(b));
  }

  return result;
};

export const chineseStyles = ['hei', 'rounded', 'ming', 'calligraphy'] as const;
export const moods = [
  'business',
  'fancy',
  'calm',
  'playful',
  'cute',
  'artistic',
  'vintage',
  'loud',
  'sophisticated',
  'futuristic',
  'active',
  'stiff',
  'innovative',
  'happy',
  'childlike',
  'rugged',
  'awkward',
  'excited',
] as const;

export const moodGroup = (mood: string, locale: string) => {
  if (mood === 'playful' && /^(zh|ja)/.test(locale)) return 'cute';

  if (mood === 'excited' && locale.startsWith('zh')) return 'happy';

  return mood;
};

export const inFontCategory = (font: CatalogFont, category: string, locale: string) => {
  if (!category || category === font.category) return true;

  const key = normalize(font.family);

  if (tags.get(category)?.has(key)) return true;

  if (category === 'cute' && moodGroup('playful', locale) === category) return tags.get('playful')?.has(key);

  if (category === 'happy' && moodGroup('excited', locale) === category) return tags.get('excited')?.has(key);

  return false;
};
