import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useGoogleFontStore } from '@core/app/stores/googleFontStore';
import { type CatalogFont, getFontCatalog, TRADITIONAL } from '@core/helpers/fonts/fontCatalog';
import { type GoogleFontItem, googleFontsApiCache } from '@core/helpers/fonts/googleFontsApiCache';
import { onCatalogUpdate } from '@core/helpers/fonts/webFontCatalog';
import webFonts from '@core/helpers/fonts/webFonts';
import { getActiveLang } from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

const CATEGORIES = ['serif', 'sans-serif', 'display', 'handwriting', 'monospace'] as const;
const CJK = [TRADITIONAL, 'chinese-simplified', 'chinese-hongkong', 'japanese', 'korean'];

const languageOptionsFor = (fonts: CatalogFont[], locale: string) => {
  const labels: Record<string, string> = {
    'chinese-hongkong': 'Chinese (Hong Kong)',
    'chinese-simplified': 'Chinese Simplified',
    [TRADITIONAL]: 'Chinese Traditional',
  };

  if (locale.startsWith('zh')) {
    Object.assign(labels, {
      'chinese-hongkong': locale === 'zh-cn' ? '中文（香港）' : '香港中文',
      'chinese-simplified': '简体中文',
      japanese: '日本語',
      korean: '한국어',
      latin: '拉丁字母',
      [TRADITIONAL]: '繁體中文',
    });
  }

  const subsets = new Set(fonts.flatMap((font) => font.subsets));
  const ordered = [
    ...CJK.filter((key) => subsets.has(key)),
    ...[...subsets].filter((key) => !CJK.includes(key)).sort(),
  ];

  return ordered.map((value) => ({
    label:
      labels[value] ??
      value
        .replace(/-ext$/, '-extended')
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' '),
    value,
  }));
};

export const useGoogleFontData = () => {
  const [items, setItems] = useState<GoogleFontItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [beamFonts, setBeamFonts] = useState(() => webFonts.getAvailableFonts(getActiveLang()));
  const pendingPreviews = useRef(new Map<string, Promise<void>>());
  const loadGoogleFontForPreview = useGoogleFontStore((state) => state.loadGoogleFontForPreview);
  const loadGoogleFont = useGoogleFontStore((state) => state.loadGoogleFont);
  const { google_font_panel: t } = useI18n();
  const locale = getActiveLang();

  useEffect(() => {
    const update = () => setBeamFonts(webFonts.getAvailableFonts(locale));

    update();

    return onCatalogUpdate(update);
  }, [locale]);

  const fetchGoogleFonts = useCallback(async () => {
    setIsLoading(true);

    try {
      const data = await googleFontsApiCache.getCache();

      setItems(data.items || []);
    } catch (error) {
      console.error('Failed to fetch Google Fonts:', error);
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fonts = useMemo(
    () => (items.length ? getFontCatalog(items, beamFonts, locale) : []),
    [items, beamFonts, locale],
  );
  const loadFont = useCallback(
    async ({ beam, family }: CatalogFont) => {
      const pending = pendingPreviews.current;

      if (beam || useGoogleFontStore.getState().sessionLoadedFonts.has(family)) return;

      const current = pending.get(family);

      if (current) return current;

      // A virtual row can unmount and return, or change sample text, before its CSS arrives.
      // All consumers must wait for the same sheet, including an upgrade to editing.
      const request = loadGoogleFontForPreview(family).then(() => {
        if (!useGoogleFontStore.getState().sessionLoadedFonts.has(family)) {
          throw new Error('Font preview stylesheet unavailable');
        }
      });

      pending.set(family, request);

      try {
        await request;
      } finally {
        pending.delete(family);
      }
    },
    [loadGoogleFontForPreview],
  );

  const loadFontForTextEditing = useCallback(
    async (family: string) => {
      // Let a pending single-weight sheet finish before upgrading it for editing.
      // A failed preview can still be retried by requesting the full editing sheet.
      await pendingPreviews.current.get(family)?.catch(() => undefined);
      await loadGoogleFont(family);

      const { cssLinks, failedLoads, sessionLoadedFonts } = useGoogleFontStore.getState();

      // A failed upgrade leaves the single-weight preview loaded and records no failedLoads entry.
      if (cssLinks.get(family)?.purpose === 'preview') throw new Error('Font editing stylesheet unavailable');

      if (!sessionLoadedFonts.has(family) && failedLoads.has(family)) throw new Error(failedLoads.get(family)?.error);
    },
    [loadGoogleFont],
  );

  const categoryOptions = useMemo(
    () => CATEGORIES.map((cat) => ({ label: t.categories[cat], value: cat })),
    [t.categories],
  );
  const languageOptions = useMemo(() => languageOptionsFor(fonts, locale), [fonts, locale]);

  return {
    categoryOptions,
    fetchGoogleFonts,
    fonts,
    isLoading,
    languageOptions,
    loadFont,
    loadFontForTextEditing,
    locale,
  };
};
