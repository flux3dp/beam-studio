import { renderHook } from '@testing-library/react';

import langEn from '@core/app/lang/en';
import langZhTw from '@core/app/lang/zh-tw';

let mockLang = langEn;

jest.mock('@core/helpers/useI18n', () => () => mockLang);

jest.mock('@core/app/stores/googleFontStore', () => ({
  useGoogleFontStore: Object.assign((selector: (state: unknown) => unknown) => selector({}), {
    getState: () => ({ sessionLoadedFonts: new Set() }),
  }),
}));
jest.mock('@core/helpers/fonts/googleFontsApiCache', () => ({ googleFontsApiCache: { getCache: jest.fn() } }));

jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => 'en' }));
jest.mock('@core/helpers/fonts/webFonts', () => ({ getAvailableFonts: () => [] }));
jest.mock('@core/helpers/fonts/webFontCatalog', () => ({ onCatalogUpdate: jest.fn() }));

import { useGoogleFontData } from './useGoogleFontData';

describe('useGoogleFontData categoryOptions', () => {
  afterEach(() => {
    mockLang = langEn;
  });

  it('labels the categories in English and keeps the Google category values', () => {
    const { result } = renderHook(() => useGoogleFontData());

    expect(result.current.categoryOptions).toEqual([
      { label: 'Serif', value: 'serif' },
      { label: 'Sans-serif', value: 'sans-serif' },
      { label: 'Display', value: 'display' },
      { label: 'Handwriting', value: 'handwriting' },
      { label: 'Monospace', value: 'monospace' },
    ]);
  });

  it('translates the category labels for Traditional Chinese', () => {
    mockLang = langZhTw;

    const { result } = renderHook(() => useGoogleFontData());

    expect(result.current.categoryOptions).toEqual([
      { label: '襯線', value: 'serif' },
      { label: '無襯線', value: 'sans-serif' },
      { label: '展示', value: 'display' },
      { label: '手寫', value: 'handwriting' },
      { label: '等寬', value: 'monospace' },
    ]);
  });
});
