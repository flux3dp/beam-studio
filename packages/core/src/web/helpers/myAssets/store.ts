/**
 * The My Assets library as React sees it. Every change reads the stored lists again, applies
 * itself to what another tab may have written meanwhile, writes, and only then updates this
 * state, so a checked star, a count or a row never shows something that did not commit.
 * Other tabs are followed through `storage` events, and the lists are read again on focus.
 */
import { create } from 'zustand';

import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { MAX_FAVORITES } from './constants';
import {
  clearLibraryStorage,
  isLibraryStorageKey,
  readArtwork,
  readFavorites,
  writeFavorites,
} from './libraryStorage';
import { getPrincipalBucket } from './principal';
import type { ArtworkRecord, FavoriteRecord, FavoriteTarget } from './types';
import { LIBRARY_SCHEMA_VERSION, LibraryError } from './types';

interface MyAssetsState {
  artwork: ArtworkRecord[];
  /** The signed-in account's local bucket, or null (signed out, or no online favorite kept yet) */
  bucket: null | string;
  /** Favorites of every account on this profile; see `selectVisibleFavorites` */
  favorites: FavoriteRecord[];
  loaded: boolean;
  /** Web Storage could not be read */
  unavailable: boolean;
}

export const useMyAssetsStore = create<MyAssetsState>(() => ({
  artwork: [],
  bucket: null,
  favorites: [],
  loaded: false,
  unavailable: false,
}));

export const favoriteTileKey = (favorite: FavoriteRecord | FavoriteTarget): string =>
  favorite.kind === 'builtin' ? favorite.key : `np/${favorite.id}`;

const matches = (favorite: FavoriteRecord, target: FavoriteTarget, bucket: null | string): boolean =>
  target.kind === 'builtin'
    ? favorite.kind === 'builtin' && favorite.key === target.key
    : favorite.kind === 'np' && favorite.id === target.id && favorite.bucket === bucket;

/** Built-in favorites, and the online ones of the signed-in account only */
export const selectVisibleFavorites = ({
  bucket,
  favorites,
}: Pick<MyAssetsState, 'bucket' | 'favorites'>): FavoriteRecord[] =>
  favorites.filter((favorite) => favorite.kind === 'builtin' || (bucket !== null && favorite.bucket === bucket));

/** Whether this profile keeps anything at all, hidden online references of other accounts included */
export const selectHasAnything = ({ artwork, favorites }: Pick<MyAssetsState, 'artwork' | 'favorites'>): boolean =>
  artwork.length > 0 || favorites.length > 0;

let syncing = false;

const startSync = (): void => {
  if (syncing) return;

  syncing = true;
  window.addEventListener('storage', (e: StorageEvent) => {
    if (isLibraryStorageKey(e.key) && useMyAssetsStore.getState().loaded) loadLibrary();
  });
  window.addEventListener('focus', () => {
    if (useMyAssetsStore.getState().loaded) loadLibrary();
  });
  eventEmitterFactory.createEventEmitter('flux-id').on('update-user', () => {
    if (useMyAssetsStore.getState().loaded) loadLibrary();
  });
};

/** Reads the library (again). Storage that cannot be read leaves Icons working and offers Retry. */
export const loadLibrary = (): void => {
  startSync();

  try {
    useMyAssetsStore.setState({
      artwork: readArtwork(),
      bucket: getPrincipalBucket(),
      favorites: readFavorites(),
      loaded: true,
      unavailable: false,
    });
  } catch (error) {
    console.error('My Assets: cannot read the library', error);
    useMyAssetsStore.setState({ loaded: true, unavailable: true });
  }
};

/**
 * Keeps the icon, or lets it go when it is kept already. Commits at once.
 * @returns whether the icon is kept now
 * @throws LibraryError (`full`, `quota`, `unavailable`); the stored state is unchanged then
 */
export const toggleFavorite = (target: FavoriteTarget): boolean => {
  const bucket = target.kind === 'np' ? getPrincipalBucket(undefined, { create: true }) : getPrincipalBucket();

  if (target.kind === 'np' && !bucket) throw new LibraryError('unavailable');

  const favorites = readFavorites();
  const kept = favorites.some((favorite) => matches(favorite, target, bucket));
  let next: FavoriteRecord[];

  if (kept) {
    next = favorites.filter((favorite) => !matches(favorite, target, bucket));
  } else {
    if (favorites.length >= MAX_FAVORITES) throw new LibraryError('full');

    const addedAt = Date.now();

    next = [
      target.kind === 'builtin'
        ? { addedAt, key: target.key, kind: 'builtin', version: LIBRARY_SCHEMA_VERSION }
        : { addedAt, bucket: bucket!, id: target.id, kind: 'np', version: LIBRARY_SCHEMA_VERSION },
      ...favorites,
    ];
  }

  writeFavorites(next);
  useMyAssetsStore.setState({ bucket, favorites: next, unavailable: false });

  return !kept;
};

/** @throws LibraryError (`quota`, `unavailable`) */
export const removeFavorite = (favorite: FavoriteRecord): void => {
  const target: FavoriteTarget = favorite.kind === 'builtin' ? favorite : { id: favorite.id, kind: 'np' };
  const favorites = readFavorites();
  const next = favorites.filter(
    (item) => !matches(item, target, favorite.kind === 'np' ? favorite.bucket : null),
  );

  writeFavorites(next);
  useMyAssetsStore.setState({ favorites: next });
};

/**
 * Removes all favorites (of every account on this profile) and all saved artwork. Documents,
 * the built-in icons, Recently Used and other app data stay.
 * @throws LibraryError `unavailable`
 */
export const clearLibrary = (): void => {
  clearLibraryStorage();
  useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], unavailable: false });
};
