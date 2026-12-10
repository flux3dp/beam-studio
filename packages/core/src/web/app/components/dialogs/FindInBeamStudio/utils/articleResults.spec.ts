import i18n from '@core/helpers/i18n';

import { getArticleResults, getHelpCenterSearchResult, getHelpCenterSearchUrl } from './articleResults';
import { getSettingResults } from './settingResults';

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const lang = i18n.lang;
const t = lang.find_in_beam_studio;

describe('getArticleResults', () => {
  test('Materials, Safety and the maintenance guide of a model that has them', () => {
    const results = getArticleResults({ isOnline: true, lang, workarea: 'fbb2' });

    expect(results.map(({ id, label }) => [id, label])).toEqual([
      ['article:materials', lang.flux_101.lessons['1-3']],
      ['article:safety', lang.flux_101.lessons['1-2']],
      ['article:maintenance', 'Beambox II maintenance guide'],
    ]);
    expect(results[0].activation).toEqual({
      type: 'external',
      url: 'https://support.flux3dp.com/hc/en-us/articles/4546842125455',
    });
    expect(results[1].activation).toEqual({
      type: 'external',
      url: 'https://support.flux3dp.com/hc/en-us/articles/11289780652303',
    });
    expect(
      results.every(
        ({ external, kind, path }) => external && kind === 'article' && path[0] === lang.topbar.menu.help_center,
      ),
    ).toBe(true);
  });

  test('a model without a Safety article or maintenance guide gets only Materials', () => {
    expect(getArticleResults({ isOnline: true, lang, workarea: 'flv1' }).map(({ id }) => id)).toEqual([
      'article:materials',
    ]);
  });

  test('offline: listed, disabled, with the reason', () => {
    const [materials] = getArticleResults({ isOnline: false, lang, workarea: 'fbb2' });

    expect(materials).toMatchObject({ disabled: true, reason: t.needs_internet });
  });
});

describe('Help Center search', () => {
  test('encodes the exact query, spaces and ampersands included', () => {
    expect(getHelpCenterSearchUrl('air assist & fumes')).toBe(
      'https://support.flux3dp.com/hc/en-us/search?query=air%20assist%20%26%20fumes',
    );
  });

  test('is a Help Center row that opens externally', () => {
    expect(getHelpCenterSearchResult('fumes', { isOnline: true, lang })).toMatchObject({
      disabled: false,
      external: true,
      kind: 'help-center',
      label: 'Search Help Center for “fumes”',
    });
  });
});

describe('getSettingResults', () => {
  test('the four web anchors, each with its category, row and control', () => {
    mockIsWeb.mockReturnValue(true);

    expect(getSettingResults({ isMobile: false, lang }).map(({ activation, path }) => [activation, path[1]])).toEqual([
      [
        { category: 'general', focusId: 'select-lang', rowId: 'select-lang-label', type: 'setting' },
        lang.settings.groups.general,
      ],
      [
        {
          category: 'camera',
          focusId: 'set-camera-preview-speed-level',
          rowId: 'set-camera-preview-speed-level-label',
          type: 'setting',
        },
        lang.settings.groups.camera,
      ],
      [
        {
          category: 'camera',
          focusId: 'set-keep-preview-result',
          rowId: 'set-keep-preview-result-label',
          type: 'setting',
        },
        lang.settings.groups.camera,
      ],
      [
        { category: 'privacy', focusId: 'set-sentry', rowId: 'set-sentry-label', type: 'setting' },
        lang.settings.groups.privacy,
      ],
    ]);
  });

  test('Auto Save only where its category exists (the desktop app)', () => {
    mockIsWeb.mockReturnValue(false);

    expect(getSettingResults({ isMobile: false, lang }).map(({ id }) => id)).toContain('setting:set-auto-save');
  });
});
