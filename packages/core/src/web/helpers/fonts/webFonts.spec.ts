import type { WebFontCatalogEntry } from '@core/interfaces/IFont';

import type WebFonts from './webFonts';

const mockGetCached = jest.fn();
const mockIsWeb = jest.fn();

jest.mock('./webFontCatalog', () => ({ getCached: () => mockGetCached() }));
jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const S3 = 'https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/';

/** A catalog-only font: never bundled, so merge rules for new fonts apply (a bundled name would be an override). */
const entry = (overrides: Partial<WebFontCatalogEntry> = {}): WebFontCatalogEntry => ({
  displayName: '目錄測試體',
  family: 'Catalog Test Sans',
  fileName: 'CatalogTestSans-Bold.ttf',
  fontkitError: false,
  hidden: false,
  italic: false,
  postscriptName: 'CatalogTestSans-Bold',
  style: 'Bold',
  supportLangs: ['zh-tw'],
  url: 'https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/CatalogTestSans-Bold.ttf',
  weight: 700,
  ...overrides,
});

/** Bundled in webFonts.ts on main: the identity a catalog entry must repeat to touch it. */
const passengers = (overrides: Partial<WebFontCatalogEntry> = {}) =>
  entry({
    displayName: 'Passengers',
    family: 'passengers script',
    fileName: 'PassengersScript.ttf',
    postscriptName: 'PassengersScript-Regular',
    style: 'Regular',
    weight: 400,
    ...overrides,
  });

/** Load webFonts.ts fresh, as at app start, with `cached` as the stored catalog. */
const load = (cached: WebFontCatalogEntry[] = []): typeof WebFonts => {
  mockGetCached.mockReturnValue(cached);

  let webFonts: typeof WebFonts;

  jest.isolateModules(() => {
    webFonts = require('./webFonts').default;
  });

  return webFonts!;
};

const postscriptNames = (fonts: Array<{ postscriptName: string }>) => fonts.map((font) => font.postscriptName);

describe('webFonts catalog merge', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(true);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    document.head.innerHTML = '';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('without a catalog only bundled fonts are listed', () => {
    const webFonts = load();

    expect(postscriptNames(webFonts.getAvailableFonts())).toContain('PassengersScript-Regular');
    expect(webFonts.allFontNames.has('Catalog Test Sans')).toBe(false);
  });

  test('the cached catalog is merged before the module is used', () => {
    const webFonts = load([entry()]);

    expect(webFonts.allFontNames.has('Catalog Test Sans')).toBe(true);
    expect(webFonts.getAvailableFonts('zh-tw').at(-1)).toMatchObject({
      family: 'Catalog Test Sans',
      postscriptName: 'CatalogTestSans-Bold',
      url: entry().url,
    });
    expect(postscriptNames(webFonts.getAvailableFonts('en'))).not.toContain('CatalogTestSans-Bold');
    expect(webFonts.getCatalogDisplayName('Catalog Test Sans')).toBe('目錄測試體');
  });

  test('mergeCatalog replaces the previous catalog', () => {
    const webFonts = load([entry()]);

    webFonts.mergeCatalog([entry({ family: 'Other', postscriptName: 'Other-Regular' })]);
    expect(webFonts.allFontNames.has('Catalog Test Sans')).toBe(false);
    expect(webFonts.allFontNames.has('Other')).toBe(true);
    expect(webFonts.allFontNames.has('passengers script')).toBe(true);
  });

  test('hidden fonts resolve but stay out of the menu', () => {
    const webFonts = load([entry({ hidden: true })]);

    expect(webFonts.allFontNames.has('Catalog Test Sans')).toBe(true);
    expect(postscriptNames(webFonts.getAvailableFonts('zh-tw'))).not.toContain('CatalogTestSans-Bold');
    expect(postscriptNames(webFonts.getAvailableFonts(undefined, { includeHidden: true }))).toContain(
      'CatalogTestSans-Bold',
    );
  });

  test('one entry per PostScript name', () => {
    const webFonts = load([entry(), entry({ displayName: 'second copy' })]);
    const all = postscriptNames(webFonts.getAvailableFonts());

    expect(all.filter((name) => name === 'CatalogTestSans-Bold')).toHaveLength(1);
    expect(webFonts.getCatalogDisplayName('Catalog Test Sans')).toBe('目錄測試體');
  });

  test('a bundled font takes only presentation fields from the catalog', () => {
    const webFonts = load([passengers({ displayName: '乘客', supportLangs: ['zh-tw'] })]);
    const all = webFonts.getAvailableFonts();

    expect(all.filter((font) => font.postscriptName === 'PassengersScript-Regular')).toEqual([
      expect.objectContaining({ fileName: 'PassengersScript.ttf', supportLangs: ['zh-tw'] }),
    ]);
    expect(all.find((font) => font.postscriptName === 'PassengersScript-Regular')?.url).toBeUndefined();
    expect(postscriptNames(webFonts.getAvailableFonts('en'))).not.toContain('PassengersScript-Regular');
    expect(webFonts.getCatalogDisplayName('passengers script')).toBe('乘客');
  });

  test.each([
    ['family', { family: 'Other Family' }],
    ['file name', { fileName: 'Other.ttf' }],
    ['weight', { weight: 700 }],
  ])('a catalog entry that changes a bundled font %s is ignored', (_, change) => {
    const webFonts = load([passengers({ ...change, displayName: '乘客', hidden: true })]);

    expect(postscriptNames(webFonts.getAvailableFonts('en'))).toContain('PassengersScript-Regular');
    expect(webFonts.getCatalogDisplayName('passengers script')).toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('PassengersScript-Regular'));
  });

  test('desktop hides catalog fonts fontkit cannot draw', () => {
    mockIsWeb.mockReturnValue(false);

    const webFonts = load([entry({ fontkitError: true })]);

    expect(postscriptNames(webFonts.getAvailableFonts('zh-tw'))).not.toContain('CatalogTestSans-Bold');
  });

  test('@font-face uses the catalog URL, and the S3 path for bundled fonts', () => {
    const webFonts = load([entry()]);

    webFonts.applyStyle(webFonts.getAvailableFonts('zh-tw').filter((font) => font.family !== 'passengers script'));
    webFonts.applyStyle(webFonts.getAvailableFonts('en').filter((font) => font.family === 'passengers script'));

    const css = document.head.innerHTML;

    expect(css).toContain(`url('${entry().url}')`);
    expect(css).toContain(`url('${S3}PassengersScript.ttf')`);
  });

  test('Carlito is one family (the Regular entry used to say `carlito`)', () => {
    const carlito = load()
      .getAvailableFonts()
      .filter((font) => font.family.toLowerCase() === 'carlito');

    expect(new Set(carlito.map((font) => font.family))).toEqual(new Set(['Carlito']));
    expect(carlito).toHaveLength(4);
  });

  test('every .ttc entry points at its face: TW is face 0, JP face 1', () => {
    // Face order read from every bundled collection (each holds a TW face, then a JP face). fontkit uses this index;
    // a wrong one draws the other region's glyphs and misjudges which characters the font supports.
    const collections = load()
      .getAvailableFonts()
      .filter((font) => font.fileName?.toLowerCase().endsWith('.ttc'));

    expect(collections).toHaveLength(20);
    collections.forEach((font) => {
      expect([font.postscriptName, font.collectionIdx]).toEqual([
        font.postscriptName,
        font.family.endsWith(' JP') ? 1 : 0,
      ]);
    });
  });

  test('catalog previews are kept per family', () => {
    const webFonts = load([entry({ previewUrl: 'https://bucket.test/font-preview/CatalogTestSans.svg' })]);

    expect(webFonts.getCatalogPreviewUrl('Catalog Test Sans')).toBe(
      'https://bucket.test/font-preview/CatalogTestSans.svg',
    );
    expect(webFonts.getCatalogPreviewUrl('passengers script')).toBeUndefined();
  });
});
