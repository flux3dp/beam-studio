import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { WebFontCatalogEntry } from '@core/interfaces/IFont';

const mockRefresh = jest.fn();
const mockMonotypeFonts = jest.fn();
let mockCatalogListener: ((fonts: unknown[]) => void) | undefined;

// Like the real module: a successful refresh hands the entries to the listener before resolving.
jest.mock('./webFontCatalog', () => ({
  getCached: () => [],
  onCatalogUpdate: (listener: (fonts: unknown[]) => void) => {
    mockCatalogListener = listener;
  },
  refresh: async () => {
    const fonts = await mockRefresh();

    if (fonts) mockCatalogListener?.(fonts);

    return fonts;
  },
}));
jest.mock('./monotypeFonts', () => ({
  applyStyle: jest.fn(),
  getAvailableFonts: () => mockMonotypeFonts(),
  getUrlWithToken: jest.fn(),
}));
jest.mock('./webFonts.google', () => ({ getAvailableFonts: () => [] }));
jest.mock('@core/implementations/localFontHelper', () => ({
  findFont: () => null,
  findFonts: () => [],
  getAvailableFonts: () => [],
}));
jest.mock('@core/helpers/is-flux-plus-active', () => true);
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/api/utils-ws', () => () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));

import fontHelper, { refreshWebFontCatalog } from './fontHelper';

const catalogEntry = (overrides: Partial<WebFontCatalogEntry> = {}): WebFontCatalogEntry => ({
  displayName: '目錄測試體',
  family: 'Catalog Test Sans',
  fileName: 'CatalogTestSans-Bold.ttf',
  fontkitError: false,
  hidden: false,
  italic: false,
  postscriptName: 'CatalogTestSans-Bold',
  previewUrl: 'https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/font-preview/Catalog%20Test%20Sans.svg',
  style: 'Bold',
  url: 'https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/CatalogTestSans-Bold.ttf',
  weight: 700,
  ...overrides,
});

const monotypeFont = { family: 'Monotype Sans', hasLoaded: false, italic: false, postscriptName: 'MonotypeSans' };

const postscriptNames = (fonts: Array<{ postscriptName?: string }>) => fonts.map((font) => font.postscriptName);

describe('fontHelper web font catalog', () => {
  const onFontListChange = jest.fn();

  beforeAll(async () => {
    eventEmitterFactory.createEventEmitter('font').on('FONT_LIST_CHANGED', onFontListChange);
    mockMonotypeFonts.mockResolvedValue({ monotypeLangFonts: [monotypeFont], monotypePreviewSrcMap: {} });
    await fontHelper.getMonotypeFonts();
  });

  beforeEach(() => {
    onFontListChange.mockClear();
  });

  test('a failed refresh changes nothing', async () => {
    mockRefresh.mockResolvedValueOnce(null);

    const before = fontHelper.getAvailableFonts({ queryByLang: false });

    await refreshWebFontCatalog();
    expect(fontHelper.getAvailableFonts({ queryByLang: false })).toBe(before);
    expect(onFontListChange).not.toHaveBeenCalled();
  });

  test('catalog fonts join the lists and loaded Monotype fonts survive', async () => {
    mockRefresh.mockResolvedValueOnce([catalogEntry()]);
    await refreshWebFontCatalog();

    for (const queryByLang of [true, false]) {
      const names = postscriptNames(fontHelper.getAvailableFonts({ queryByLang }));

      expect(names).toContain('CatalogTestSans-Bold');
      expect(names).toContain('MonotypeSans');
    }
    expect(onFontListChange).toHaveBeenCalledTimes(1);
  });

  test('display name and preview come from the catalog', async () => {
    mockRefresh.mockResolvedValueOnce([catalogEntry()]);
    await refreshWebFontCatalog();

    const font = fontHelper.findFont({ postscriptName: 'CatalogTestSans-Bold' });

    expect(fontHelper.getFontName(font)).toBe('目錄測試體');
    expect(fontHelper.getWebFontPreviewUrl('Catalog Test Sans')).toBe(catalogEntry().previewUrl);
  });

  test('a hidden font is out of the menu but still found for saved files', async () => {
    mockRefresh.mockResolvedValueOnce([catalogEntry({ hidden: true })]);
    await refreshWebFontCatalog();

    expect(postscriptNames(fontHelper.getAvailableFonts())).not.toContain('CatalogTestSans-Bold');
    expect(fontHelper.findFont({ postscriptName: 'CatalogTestSans-Bold' }).family).toBe('Catalog Test Sans');
  });
});
