import type Storage from '@core/implementations/storage';
import type { WebFontCatalogEntry } from '@core/interfaces/IFont';

import type * as Catalog from './webFontCatalog';

const entry = (overrides: Partial<WebFontCatalogEntry> = {}): WebFontCatalogEntry => ({
  displayName: '大波浪圓體',
  family: 'Pop Gothic CJK TC',
  fileName: 'PopGothicCjkTc-Bold.ttf',
  fontkitError: false,
  hidden: false,
  italic: false,
  postscriptName: 'PopGothicCjkTc-Bold',
  style: 'Bold',
  url: 'https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/PopGothicCjkTc-Bold.ttf',
  weight: 700,
  ...overrides,
});

/** A fresh module per test: refresh() and ready are once-per-app-start state. */
const load = () => {
  let loaded: {
    catalog: typeof Catalog;
    get: jest.Mock;
    storage: typeof Storage;
  };

  jest.isolateModules(() => {
    loaded = {
      catalog: require('./webFontCatalog'),
      get: require('@core/helpers/api/flux-id').axiosFluxId.get,
      storage: require('@core/implementations/storage').default,
    };
  });

  return loaded!;
};

describe('webFontCatalog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getCached', () => {
    test('returns nothing when nothing was stored', () => {
      expect(load().catalog.getCached()).toEqual([]);
    });

    test('returns the stored entries', () => {
      const { catalog, storage } = load();

      storage.set('web-font-catalog', { fetchedAt: 1, fonts: [entry()] });
      expect(catalog.getCached()).toEqual([entry()]);
    });

    test.each([
      ['a string', 'not an object'],
      ['fonts that are not a list', { fetchedAt: 1, fonts: 'x' }],
      ['no fonts key', { fetchedAt: 1 }],
    ])('ignores corrupt storage: %s', (_, value) => {
      const { catalog, storage } = load();

      storage.set('web-font-catalog', value as any);
      expect(catalog.getCached()).toEqual([]);
    });

    test('drops malformed entries one by one', () => {
      const { catalog, storage } = load();
      const bad = [
        { ...entry(), family: '' },
        { ...entry(), weight: '700' },
        { ...entry(), url: 'http://example.com/x.ttf' },
        { ...entry(), previewUrl: 'javascript:alert(1)' },
        { ...entry(), supportLangs: ['zh-tw', 3] },
        null,
      ];

      storage.set('web-font-catalog', { fetchedAt: 1, fonts: [...bad, entry({ postscriptName: 'Good' })] } as any);
      expect(catalog.getCached().map((e) => e.postscriptName)).toEqual(['Good']);
    });
  });

  describe('refresh', () => {
    test('fetches the catalog from flux-id and stores it', async () => {
      const { catalog, get, storage } = load();

      get.mockResolvedValueOnce({ data: { fonts: [entry()], version: 1 } });
      await expect(catalog.refresh()).resolves.toEqual([entry()]);
      expect(get).toHaveBeenCalledWith('api/beam-studio/web-fonts');
      expect(storage.get('web-font-catalog')).toEqual({ fetchedAt: expect.any(Number), fonts: [entry()] });
      expect(catalog.getCached()).toEqual([entry()]);
    });

    test('runs once per app start', async () => {
      const { catalog, get } = load();

      get.mockResolvedValue({ data: { fonts: [], version: 1 } });
      await Promise.all([catalog.refresh(), catalog.refresh()]);
      await catalog.refresh();
      expect(get).toHaveBeenCalledTimes(1);
    });

    test.each([
      ['an unknown version', { data: { fonts: [entry({ postscriptName: 'New' })], version: 2 } }],
      ['no fonts list', { data: { version: 1 } }],
      ['an empty body', { data: '' }],
    ])('keeps the cache on %s', async (_, response) => {
      const { catalog, get, storage } = load();

      storage.set('web-font-catalog', { fetchedAt: 1, fonts: [entry()] });
      get.mockResolvedValueOnce(response);
      await expect(catalog.refresh()).resolves.toBeNull();
      expect(catalog.getCached()).toEqual([entry()]);
    });

    test('keeps the cache and settles ready when the request fails', async () => {
      const { catalog, get } = load();
      const settled = jest.fn();

      catalog.ready.then(settled);
      get.mockResolvedValueOnce({ error: new Error('offline') });
      await expect(catalog.refresh()).resolves.toBeNull();
      await catalog.ready;
      expect(settled).toHaveBeenCalled();
    });

    test('drops malformed entries and keeps the rest', async () => {
      const { catalog, get } = load();

      get.mockResolvedValueOnce({ data: { fonts: [{ family: 'broken' }, entry()], version: 1 } });
      await expect(catalog.refresh()).resolves.toEqual([entry()]);
    });
  });

  describe('hasCache', () => {
    test('is false until a good catalog was stored, even an empty one', async () => {
      const { catalog, get, storage } = load();

      expect(catalog.hasCache()).toBe(false);
      storage.set('web-font-catalog', 'corrupt' as any);
      expect(catalog.hasCache()).toBe(false);
      get.mockResolvedValueOnce({ data: { fonts: [], version: 1 } });
      await catalog.refresh();
      expect(catalog.hasCache()).toBe(true);
    });
  });

  describe('onCatalogUpdate', () => {
    test('listeners get the fetched catalog before ready settles', async () => {
      const { catalog, get } = load();
      const order: string[] = [];

      catalog.onCatalogUpdate((fonts) => order.push(`listener ${fonts.length}`));
      catalog.ready.then(() => order.push('ready'));
      get.mockResolvedValueOnce({ data: { fonts: [entry()], version: 1 } });
      await catalog.refresh();
      await catalog.ready;
      expect(order).toEqual(['listener 1', 'ready']);
    });

    test('a failing listener does not lose the catalog', async () => {
      const { catalog, get } = load();

      jest.spyOn(console, 'error').mockImplementation(() => {});
      catalog.onCatalogUpdate(() => {
        throw new Error('boom');
      });
      get.mockResolvedValueOnce({ data: { fonts: [entry()], version: 1 } });
      await expect(catalog.refresh()).resolves.toEqual([entry()]);
      expect(catalog.getCached()).toEqual([entry()]);
    });

    test('listeners are not called when the fetch fails', async () => {
      const { catalog, get } = load();
      const listener = jest.fn();

      catalog.onCatalogUpdate(listener);
      get.mockResolvedValueOnce({ error: new Error('offline') });
      await catalog.refresh();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('waitForReady', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('gives up after the timeout when the catalog never arrives', async () => {
      const { catalog } = load();
      const done = jest.fn();

      catalog.waitForReady(3000).then(done);
      await jest.advanceTimersByTimeAsync(2999);
      expect(done).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(done).toHaveBeenCalled();
    });

    test('resolves as soon as the catalog settles', async () => {
      const { catalog, get } = load();
      const done = jest.fn();

      get.mockResolvedValueOnce({ data: { fonts: [], version: 1 } });
      catalog.waitForReady(3000).then(done);
      await catalog.refresh();
      await jest.advanceTimersByTimeAsync(0);
      expect(done).toHaveBeenCalled();
    });
  });
});
