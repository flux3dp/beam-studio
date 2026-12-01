import type { WebFontCatalogEntry } from '@core/interfaces/IFont';

import type WebFonts from './webFonts';

const mockGetCached = jest.fn();
const mockIsWeb = jest.fn();

jest.mock('./webFontCatalog', () => ({ getCached: () => mockGetCached() }));
jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const S3 = 'https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/';

const entry = (overrides: Partial<WebFontCatalogEntry> = {}): WebFontCatalogEntry => ({
  displayName: '大波浪圓體',
  family: 'Pop Gothic CJK TC',
  fileName: 'PopGothicCjkTc-Bold.ttf',
  fontkitError: false,
  hidden: false,
  italic: false,
  postscriptName: 'PopGothicCjkTc-Bold',
  style: 'Bold',
  supportLangs: ['zh-tw'],
  url: 'https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/PopGothicCjkTc-Bold.ttf',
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
    expect(webFonts.allFontNames.has('Pop Gothic CJK TC')).toBe(false);
  });

  test('the cached catalog is merged before the module is used', () => {
    const webFonts = load([entry()]);

    expect(webFonts.allFontNames.has('Pop Gothic CJK TC')).toBe(true);
    expect(webFonts.getAvailableFonts('zh-tw').at(-1)).toMatchObject({
      family: 'Pop Gothic CJK TC',
      postscriptName: 'PopGothicCjkTc-Bold',
      url: entry().url,
    });
    expect(postscriptNames(webFonts.getAvailableFonts('en'))).not.toContain('PopGothicCjkTc-Bold');
    expect(webFonts.getCatalogDisplayName('Pop Gothic CJK TC')).toBe('大波浪圓體');
  });

  test('mergeCatalog replaces the previous catalog', () => {
    const webFonts = load([entry()]);

    webFonts.mergeCatalog([entry({ family: 'Other', postscriptName: 'Other-Regular' })]);
    expect(webFonts.allFontNames.has('Pop Gothic CJK TC')).toBe(false);
    expect(webFonts.allFontNames.has('Other')).toBe(true);
    expect(webFonts.allFontNames.has('passengers script')).toBe(true);
  });

  test('hidden fonts resolve but stay out of the menu', () => {
    const webFonts = load([entry({ hidden: true })]);

    expect(webFonts.allFontNames.has('Pop Gothic CJK TC')).toBe(true);
    expect(postscriptNames(webFonts.getAvailableFonts('zh-tw'))).not.toContain('PopGothicCjkTc-Bold');
    expect(postscriptNames(webFonts.getAvailableFonts(undefined, { includeHidden: true }))).toContain(
      'PopGothicCjkTc-Bold',
    );
  });

  test('one entry per PostScript name', () => {
    const webFonts = load([entry(), entry({ displayName: 'second copy' })]);
    const all = postscriptNames(webFonts.getAvailableFonts());

    expect(all.filter((name) => name === 'PopGothicCjkTc-Bold')).toHaveLength(1);
    expect(webFonts.getCatalogDisplayName('Pop Gothic CJK TC')).toBe('大波浪圓體');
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

    expect(postscriptNames(webFonts.getAvailableFonts('zh-tw'))).not.toContain('PopGothicCjkTc-Bold');
  });

  test('@font-face uses the catalog URL, and the S3 path for bundled fonts', () => {
    const webFonts = load([entry()]);

    webFonts.applyStyle(webFonts.getAvailableFonts('zh-tw').filter((font) => font.family !== 'passengers script'));
    webFonts.applyStyle(webFonts.getAvailableFonts('en').filter((font) => font.family === 'passengers script'));

    const css = document.head.innerHTML;

    expect(css).toContain(`url('${entry().url}')`);
    expect(css).toContain(`url('${S3}PassengersScript.ttf')`);
  });

  test('catalog previews are kept per family', () => {
    const webFonts = load([entry({ previewUrl: 'https://bucket.test/font-preview/Pop.svg' })]);

    expect(webFonts.getCatalogPreviewUrl('Pop Gothic CJK TC')).toBe('https://bucket.test/font-preview/Pop.svg');
    expect(webFonts.getCatalogPreviewUrl('passengers script')).toBeUndefined();
  });
});
