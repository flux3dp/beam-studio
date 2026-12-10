import { ARTWORK_STORAGE_KEY, FAVORITES_STORAGE_KEY, SALT_STORAGE_KEY } from './constants';
import {
  clearLibraryStorage,
  isLibraryStorageKey,
  readArtwork,
  readFavorites,
  writeArtwork,
  writeFavorites,
} from './libraryStorage';
import type { ArtworkRecord, FavoriteRecord } from './types';
import { LibraryError } from './types';

const star: FavoriteRecord = { addedAt: 1, key: 'basic/icon-star', kind: 'builtin', version: 1 };
const seal: ArtworkRecord = {
  bounds: { height: 180, width: 350, x: 10, y: 20 },
  createdAt: 2,
  id: 'artwork-1',
  markup: '<path xmlns="http://www.w3.org/2000/svg" d="M0 0L10 10"/>',
  name: 'Shop seal',
  nameKey: 'shop seal',
  version: 1,
};

describe('My Assets library storage', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  test('round-trips favorites and artwork under its own keys', () => {
    writeFavorites([star]);
    writeArtwork([seal]);

    expect(readFavorites()).toEqual([star]);
    expect(readArtwork()).toEqual([seal]);
    expect(Object.keys(localStorage)).toEqual(expect.arrayContaining([FAVORITES_STORAGE_KEY, ARTWORK_STORAGE_KEY]));
  });

  test('validates records again on read and leaves malformed ones out', () => {
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([
        star,
        { ...star, key: '../../etc' },
        { addedAt: 1, id: '42', kind: 'np', version: 1 },
        { ...star, version: 2 },
        'nonsense',
      ]),
    );
    localStorage.setItem(
      ARTWORK_STORAGE_KEY,
      JSON.stringify([seal, { ...seal, bounds: { ...seal.bounds, width: 'wide' } }, { ...seal, markup: '' }]),
    );

    expect(readFavorites()).toEqual([star]);
    expect(readArtwork()).toEqual([seal]);
  });

  test('reads unreadable JSON as empty instead of failing', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem(FAVORITES_STORAGE_KEY, '{oops');

    expect(readFavorites()).toEqual([]);
  });

  test('reports a full browser storage as quota and writes nothing', () => {
    writeFavorites([star]);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => writeFavorites([star, { ...star, key: 'basic/icon-circle' }])).toThrow(
      expect.objectContaining({ code: 'quota' }),
    );
    expect(readFavorites()).toEqual([star]);
  });

  test('reports storage that cannot be used at all as unavailable', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(() => readFavorites()).toThrow(LibraryError);
    expect(() => readFavorites()).toThrow(expect.objectContaining({ code: 'unavailable' }));
  });

  test('clearing removes the library keys only', () => {
    localStorage.setItem('elements-history', '[{"type":"builtin"}]');
    localStorage.setItem('beambox-preference', '{}');
    writeFavorites([star]);
    writeArtwork([seal]);
    localStorage.setItem(SALT_STORAGE_KEY, 'salt');

    clearLibraryStorage();

    expect(readFavorites()).toEqual([]);
    expect(readArtwork()).toEqual([]);
    expect(localStorage.getItem(SALT_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('elements-history')).toBe('[{"type":"builtin"}]');
    expect(localStorage.getItem('beambox-preference')).toBe('{}');
  });

  test('tells its own keys from the rest, and a whole-storage clear (null key) concerns it too', () => {
    expect(isLibraryStorageKey(FAVORITES_STORAGE_KEY)).toBe(true);
    expect(isLibraryStorageKey(null)).toBe(true);
    expect(isLibraryStorageKey('elements-history')).toBe(false);
  });
});
