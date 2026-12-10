import { FAVORITES_STORAGE_KEY, MAX_FAVORITES } from './constants';
import { readFavorites, writeFavorites } from './libraryStorage';
import {
  clearLibrary,
  loadLibrary,
  removeFavorite,
  selectHasAnything,
  selectVisibleFavorites,
  toggleFavorite,
  useMyAssetsStore,
} from './store';
import type { FavoriteRecord } from './types';

const builtin = (key: string, addedAt = 1): FavoriteRecord => ({ addedAt, key, kind: 'builtin', version: 1 });

describe('My Assets store: built-in favorites', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
  });

  test('keeps an icon once, newest first, and lets it go on the next toggle', () => {
    expect(toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' })).toBe(true);
    expect(toggleFavorite({ key: 'basic/icon-circle', kind: 'builtin' })).toBe(true);

    expect(useMyAssetsStore.getState().favorites.map((f) => f.kind === 'builtin' && f.key)).toEqual([
      'basic/icon-circle',
      'basic/icon-star',
    ]);
    expect(readFavorites()).toHaveLength(2);

    expect(toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' })).toBe(false);
    expect(readFavorites().map((f) => f.kind === 'builtin' && f.key)).toEqual(['basic/icon-circle']);
  });

  test('applies a toggle to what another tab stored meanwhile', () => {
    toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' });
    // another tab adds one; this tab has not reloaded
    writeFavorites([builtin('decor/i_corner-3', 5), ...readFavorites()]);

    toggleFavorite({ key: 'basic/icon-circle', kind: 'builtin' });

    expect(readFavorites().map((f) => f.kind === 'builtin' && f.key)).toEqual([
      'basic/icon-circle',
      'decor/i_corner-3',
      'basic/icon-star',
    ]);
  });

  test('a failed write changes neither storage nor the shown state', () => {
    toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => toggleFavorite({ key: 'basic/icon-circle', kind: 'builtin' })).toThrow(
      expect.objectContaining({ code: 'quota' }),
    );
    expect(useMyAssetsStore.getState().favorites).toHaveLength(1);
    expect(readFavorites()).toHaveLength(1);
  });

  test('refuses a favorite beyond the limit without evicting one', () => {
    writeFavorites(Array.from({ length: MAX_FAVORITES }, (_, i) => builtin(`basic/icon-${i}`)));

    expect(() => toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' })).toThrow(
      expect.objectContaining({ code: 'full' }),
    );
    expect(readFavorites()).toHaveLength(MAX_FAVORITES);
    // letting one go still works at the limit
    expect(toggleFavorite({ key: 'basic/icon-0', kind: 'builtin' })).toBe(false);
  });

  test('removes one favorite', () => {
    writeFavorites([builtin('basic/icon-star'), builtin('basic/icon-circle')]);
    loadLibrary();

    removeFavorite(builtin('basic/icon-star'));

    expect(useMyAssetsStore.getState().favorites.map((f) => f.kind === 'builtin' && f.key)).toEqual([
      'basic/icon-circle',
    ]);
  });

  test('follows other tabs: a storage event of the library reloads it', () => {
    loadLibrary();
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-star')]));

    window.dispatchEvent(new StorageEvent('storage', { key: FAVORITES_STORAGE_KEY }));

    expect(useMyAssetsStore.getState().favorites).toHaveLength(1);

    // a clear in another tab, and an unrelated key
    localStorage.removeItem(FAVORITES_STORAGE_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: 'elements-history' }));
    expect(useMyAssetsStore.getState().favorites).toHaveLength(1);
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(useMyAssetsStore.getState().favorites).toHaveLength(0);
  });

  test('reads again when the window gets focus', () => {
    loadLibrary();
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-star')]));

    window.dispatchEvent(new Event('focus'));

    expect(useMyAssetsStore.getState().favorites).toHaveLength(1);
  });

  test('storage that cannot be read is reported, and Retry reads again', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    loadLibrary();
    expect(useMyAssetsStore.getState()).toMatchObject({ loaded: true, unavailable: true });

    getItem.mockRestore();
    loadLibrary();
    expect(useMyAssetsStore.getState().unavailable).toBe(false);
  });

  test('clear library empties favorites and keeps the icon history', () => {
    localStorage.setItem('elements-history', '[]');
    toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' });

    expect(selectHasAnything(useMyAssetsStore.getState())).toBe(true);

    clearLibrary();

    expect(selectHasAnything(useMyAssetsStore.getState())).toBe(false);
    expect(readFavorites()).toEqual([]);
    expect(localStorage.getItem('elements-history')).toBe('[]');
  });

  test('shows built-in favorites signed out', () => {
    expect(selectVisibleFavorites({ bucket: null, favorites: [builtin('basic/icon-star')] })).toHaveLength(1);
  });
});
