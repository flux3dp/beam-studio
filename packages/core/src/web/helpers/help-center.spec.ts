import i18n from '@core/helpers/i18n';

const deviceMasterMock: { currentDevice: null | { info: { model?: string } } } = { currentDevice: null };

jest.mock('./device-master', () => ({
  get currentDevice() {
    return deviceMasterMock.currentDevice;
  },
}));

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: mockGetSelectedDevice,
}));

const mockGetState = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: {
    getState: mockGetState,
  },
}));

import { getHelpCenterURL, HELP_CENTER_ARTICLES, resolveArticle, resolveKey } from './help-center';

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(i18n, 'getActiveLang').mockReturnValue('en');
  deviceMasterMock.currentDevice = null;
  mockGetSelectedDevice.mockReturnValue(null);
  mockGetState.mockReturnValue({ workarea: 'fbm1' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('resolveKey', () => {
  test('uses explicit key when provided', () => {
    expect(resolveKey('ado1')).toBe('ado1');
  });

  test('falls back to common when no key and no ref', () => {
    expect(resolveKey()).toBe('common');
  });

  test('resolves key from current_device model', () => {
    deviceMasterMock.currentDevice = { info: { model: 'fbb1b' } };
    expect(resolveKey(undefined, ['current_device'])).toBe('fbb1b');
  });

  test('resolves key from selected_device model', () => {
    mockGetSelectedDevice.mockReturnValue({ model: 'fhexa1' });
    expect(resolveKey(undefined, ['selected_device'])).toBe('fhexa1');
  });

  test('resolves key from workarea', () => {
    mockGetState.mockReturnValue({ workarea: 'fbm2' });
    expect(resolveKey(undefined, ['workarea'])).toBe('fbm2');
  });

  test('tries refs in order and skips ones without a model', () => {
    deviceMasterMock.currentDevice = null; // current_device has no model
    mockGetSelectedDevice.mockReturnValue({ model: 'fbm1' });
    expect(resolveKey(undefined, ['current_device', 'selected_device'])).toBe('fbm1');
  });

  test('falls back to common when refs yield no model', () => {
    deviceMasterMock.currentDevice = null;
    mockGetSelectedDevice.mockReturnValue(null);
    expect(resolveKey(undefined, ['current_device', 'selected_device'])).toBe('common');
  });
});

describe('resolveArticle', () => {
  test('tries keys in order and skips ones without an article', () => {
    expect(resolveArticle(HELP_CENTER_ARTICLES[901], ['ado1', 'fbb1b'], 'en-us')).toBe(HELP_CENTER_ARTICLES[901].ado1);
    expect(resolveArticle(HELP_CENTER_ARTICLES[803], ['fbm2', 'common'], 'en-us')).toBe(
      HELP_CENTER_ARTICLES[803].common,
    );
  });

  test('checks MISSING_TRANSLATIONS with given language', () => {
    // Mock data for testing
    expect(resolveArticle({ common: -123 }, ['common'], 'ok_lang' as any)).toBe(-123);
    expect(resolveArticle({ common: -123 }, ['common'], '_test' as any)).toBe(undefined);
  });
});

describe('getHelpCenterURL language handling', () => {
  test('maps zh-tw active lang to zh-tw path', () => {
    jest.mocked(i18n.getActiveLang).mockReturnValue('zh-tw');
    expect(getHelpCenterURL(801)).toContain('/zh-tw/articles/');
  });

  test('maps jp active lang to en-us path', () => {
    jest.mocked(i18n.getActiveLang).mockReturnValue('jp');
    expect(getHelpCenterURL(801)).toContain('/en-us/articles/');
  });

  test('maps zh-cn active lang to en-us path', () => {
    jest.mocked(i18n.getActiveLang).mockReturnValue('zh-cn');
    expect(getHelpCenterURL(801)).toContain('/en-us/articles/');
  });

  test('explicit lang option overrides active lang', () => {
    expect(getHelpCenterURL(801, { lang: 'zh-tw' })).toContain('/zh-tw/articles/');
    expect(i18n.getActiveLang).not.toHaveBeenCalled();
  });
});

describe('getHelpCenterURL fallback behavior', () => {
  test('returns home URL when no article and allowHome is true', () => {
    expect(getHelpCenterURL(99999, { allowHome: true })).toMatch(/\/en-us$/);
  });

  test('returns undefined when no article and allowHome is not set', () => {
    expect(getHelpCenterURL(99999)).toBeUndefined();
  });
});

describe('published machine articles', () => {
  test.each([
    ['fbb2', 10814847067791, 10722024534543],
    ['fbm2', 14166890705295, 14066666269839],
    ['fhx2rf', 14811500990863, 14811427426703],
  ] as const)('keeps homing and back cover separate on %s', (key, homing, back) => {
    deviceMasterMock.currentDevice = { info: { model: 'ado1' } };
    for (const lang of ['en-us', 'zh-tw']) {
      const base = 'https://support.flux3dp.com/hc/' + lang + '/articles/';

      expect(getHelpCenterURL(904, { key, lang })).toBe(base + homing);
      expect(getHelpCenterURL(920, { key, lang })).toBe(base + back);
      expect(getHelpCenterURL(934, { key, lang })).toBe(base + '17250746251791');
    }
  });

  test('does not substitute another model or a missing translation', () => {
    expect(getHelpCenterURL(920, { key: 'ado1' })).toBeUndefined();
    expect(getHelpCenterURL(903, { key: 'fhx2rf', lang: 'zh-tw' })).toBeUndefined();
    expect(getHelpCenterURL(904, { key: 'fbb1p' })).toBe(getHelpCenterURL(904, { key: 'fbb1b' }));
  });
});

describe('model-specific troubleshooting articles', () => {
  test.each([
    [803, 'fpm1', 13025728183055],
    [803, 'fbb2', 360001791895],
    [905, 'fbm1', 4402854459791],
    [905, 'fbb1b', 4402861746063],
    [905, 'fbb1p', 4402861746063],
    [891, 'ado1', 7685514782607],
    [892, 'fhx2rf', 14800383585679],
    [932, 'fhx2rf', 18599177431439],
    [940, 'fbb2', 12883199791887],
    [940, 'fhx2rf', 14811471765903],
    [914, 'ado1', 9368607417743],
  ] as const)('links #%i on %s to the published article', (code, key, id) => {
    expect(getHelpCenterURL(code, { key, lang: 'en-us' })).toBe('https://support.flux3dp.com/hc/en-us/articles/' + id);
  });

  test('does not offer a missing translation or an article for another model', () => {
    expect(getHelpCenterURL(905, { key: 'fbb1b', lang: 'zh-tw' })).toBeUndefined();
    expect(getHelpCenterURL(922, { key: 'fbm2' })).toBeUndefined();
    expect(getHelpCenterURL(932, { key: 'fbb2' })).toBeUndefined();
    expect(getHelpCenterURL(940, { key: 'ado1' })).toBeUndefined();
    expect(getHelpCenterURL(914, { key: 'fbm2' })).toBeUndefined();
  });
});
