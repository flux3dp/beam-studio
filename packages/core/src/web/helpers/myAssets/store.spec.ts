import { getCurrentUser, getNPIconByID } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { FAVORITES_STORAGE_KEY, MAX_ARTWORK, MAX_FAVORITES, MAX_FRAGMENT_BYTES } from './constants';
import { readArtwork, readFavorites, writeArtwork, writeFavorites } from './libraryStorage';
import {
  clearLibrary,
  isArtworkNameTaken,
  loadLibrary,
  removeArtwork,
  removeFavorite,
  saveArtwork,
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

    // and when its tab comes back to the front
    localStorage.removeItem(FAVORITES_STORAGE_KEY);
    document.dispatchEvent(new Event('visibilitychange'));

    expect(useMyAssetsStore.getState().favorites).toHaveLength(0);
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

describe('My Assets store: saved artwork', () => {
  const bounds = { height: 180, width: 350, x: 0, y: 0 };
  const markup = '<path xmlns="http://www.w3.org/2000/svg" d="M0 0L10 10"/>';

  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
  });

  test('saves under a trimmed, normalized name, newest first', () => {
    saveArtwork({ bounds, markup, name: 'Shop seal' });

    // "é" typed as e + combining accent is stored composed
    const second = saveArtwork({ bounds, markup, name: '  Cafe\u0301 logo ' });

    expect(second).toMatchObject({ bounds, markup, name: 'Caf\u00E9 logo', nameKey: 'caf\u00E9 logo', version: 1 });
    expect(readArtwork().map(({ name }) => name)).toEqual(['Caf\u00E9 logo', 'Shop seal']);
    expect(useMyAssetsStore.getState().artwork).toHaveLength(2);
    expect(second.id).toMatch(/^[\da-f]{32}$/);
  });

  test('refuses a name in use, whatever its case or composition, and keeps the first item', () => {
    saveArtwork({ bounds, markup, name: 'Shop seal' });

    expect(isArtworkNameTaken(' SHOP SEAL')).toBe(true);
    expect(() => saveArtwork({ bounds, markup: `${markup} `, name: ' SHOP seal ' })).toThrow(
      expect.objectContaining({ code: 'name_taken' }),
    );
    expect(readArtwork()).toHaveLength(1);
    expect(readArtwork()[0].markup).toBe(markup);
  });

  test('treats final and medial sigma alike for new and previously stored keys', () => {
    const first = saveArtwork({ bounds, markup, name: 'ΟΣ' });

    expect(isArtworkNameTaken('οσ')).toBe(true);
    writeArtwork([{ ...first, nameKey: 'ος' }]);
    expect(() => saveArtwork({ bounds, markup, name: 'οσ' })).toThrow(expect.objectContaining({ code: 'name_taken' }));
  });

  test('checks the name against what another tab saved a moment ago', () => {
    // this tab has not seen the other tab's save
    writeArtwork([{ bounds, createdAt: 1, id: 'other', markup, name: 'Logo', nameKey: 'logo', version: 1 }]);

    expect(() => saveArtwork({ bounds, markup, name: 'logo' })).toThrow(
      expect.objectContaining({ code: 'name_taken' }),
    );
  });

  test.each([
    ['empty', '   ', false],
    ['invisible formatting only', ' \u200B\u200D\uFE0F ', false],
    ['emoji with joiners', '👩‍👧', true],
    ['60 Chinese characters', '印'.repeat(60), true],
    ['61 characters', 'a'.repeat(61), false],
    ['emoji counted as one each', '👍🏽'.repeat(60), true],
    ['right-to-left text', 'שלט החנות', true],
  ])('accepts names of 1–60 characters: %s', (_, name, valid) => {
    if (valid) expect(saveArtwork({ bounds, markup, name }).name).toBe(name.trim());
    else expect(() => saveArtwork({ bounds, markup, name })).toThrow(expect.objectContaining({ code: 'name_length' }));
  });

  test('refuses a fragment over 1 MiB and a library at its count limit, without evicting', () => {
    expect(() => saveArtwork({ bounds, markup: 'x'.repeat(MAX_FRAGMENT_BYTES + 1), name: 'Big' })).toThrow(
      expect.objectContaining({ code: 'oversize' }),
    );

    writeArtwork(
      Array.from({ length: MAX_ARTWORK }, (_, i) => ({
        bounds,
        createdAt: i,
        id: `id-${i}`,
        markup,
        name: `Item ${i}`,
        nameKey: `item ${i}`,
        version: 1 as const,
      })),
    );

    expect(() => saveArtwork({ bounds, markup, name: 'One more' })).toThrow(expect.objectContaining({ code: 'full' }));
    expect(readArtwork()).toHaveLength(MAX_ARTWORK);
  });

  test('a storage failure saves nothing; once space is freed, one retry saves exactly one item', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => saveArtwork({ bounds, markup, name: 'Shop seal' })).toThrow(
      expect.objectContaining({ code: 'quota' }),
    );
    expect(readArtwork()).toEqual([]);
    expect(useMyAssetsStore.getState().artwork).toEqual([]);

    setItem.mockRestore();
    saveArtwork({ bounds, markup, name: 'Shop seal' });

    expect(readArtwork()).toHaveLength(1);
  });

  test('removes one saved item', () => {
    const kept = saveArtwork({ bounds, markup, name: 'Keep' });
    const gone = saveArtwork({ bounds, markup, name: 'Gone' });

    removeArtwork(gone.id);

    expect(readArtwork()).toEqual([kept]);
  });

  test('clear library takes saved artwork too', () => {
    saveArtwork({ bounds, markup, name: 'Shop seal' });

    clearLibrary();

    expect(readArtwork()).toEqual([]);
    expect(useMyAssetsStore.getState().artwork).toEqual([]);
  });
});

describe('My Assets store: online favorites', () => {
  // made-up accounts: no real identity belongs in a test
  const ACCOUNT_A = { email: 'account-a@example.test' };
  const ACCOUNT_B = { email: 'account-b@example.test' };

  const signIn = (user: null | typeof ACCOUNT_A) => {
    (getCurrentUser as jest.Mock).mockReturnValue(user);
    eventEmitterFactory.createEventEmitter('flux-id').emit('update-user', user);
  };

  const visibleIds = () =>
    selectVisibleFavorites(useMyAssetsStore.getState()).map((f) => (f.kind === 'np' ? f.id : f.key));

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
    signIn(ACCOUNT_A);
    loadLibrary();
  });

  afterAll(() => signIn(null));

  test('keeps a reference only: no download, no thumbnail, no account identifier', () => {
    expect(toggleFavorite({ id: '12345', kind: 'np' })).toBe(true);

    expect(getNPIconByID).not.toHaveBeenCalled();
    expect(readFavorites()).toEqual([
      {
        addedAt: expect.any(Number),
        bucket: expect.stringMatching(/^[\da-f]{16}$/),
        id: '12345',
        kind: 'np',
        version: 1,
      },
    ]);
    expect(JSON.stringify(localStorage)).not.toContain('example.test');
  });

  test("shows an account's references to that account only; built-ins and signing back in restore them", () => {
    toggleFavorite({ id: '12345', kind: 'np' });
    toggleFavorite({ key: 'basic/icon-star', kind: 'builtin' });
    expect(visibleIds()).toEqual(['basic/icon-star', '12345']);

    signIn(null);
    expect(visibleIds()).toEqual(['basic/icon-star']);

    signIn(ACCOUNT_B);
    expect(visibleIds()).toEqual(['basic/icon-star']);
    // B keeps the same icon as a reference of its own
    toggleFavorite({ id: '12345', kind: 'np' });
    expect(readFavorites().filter((f) => f.kind === 'np')).toHaveLength(2);

    signIn(ACCOUNT_A);
    expect(visibleIds()).toEqual(['basic/icon-star', '12345']);

    // A lets it go; B's reference stays
    toggleFavorite({ id: '12345', kind: 'np' });
    expect(readFavorites().filter((f) => f.kind === 'np')).toHaveLength(1);
  });

  test("an account's reference can be removed, and Clear library takes hidden ones too", () => {
    toggleFavorite({ id: '1', kind: 'np' });
    signIn(ACCOUNT_B);
    toggleFavorite({ id: '2', kind: 'np' });

    removeFavorite(useMyAssetsStore.getState().favorites.find((f) => f.kind === 'np' && f.id === '2')!);
    expect(readFavorites().map((f) => f.kind === 'np' && f.id)).toEqual(['1']);

    clearLibrary();
    expect(readFavorites()).toEqual([]);
  });

  test('signed out, an online favorite cannot be kept', () => {
    signIn(null);

    expect(() => toggleFavorite({ id: '1', kind: 'np' })).toThrow(expect.objectContaining({ code: 'unavailable' }));
    expect(readFavorites()).toEqual([]);
  });
});
