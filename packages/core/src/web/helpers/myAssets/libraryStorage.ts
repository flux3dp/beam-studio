/**
 * The My Assets library in the renderer's Web Storage, which the web app and the desktop tabs
 * already share per profile, and which Reset Beam Studio erases with the rest of the app data.
 * Keys are separate from the app settings (`@core/implementations/storage`), so the settings file
 * of the desktop app never carries artwork, and clearing the library leaves everything else alone.
 *
 * Every read validates the records again; anything malformed is left out instead of shown.
 */
import { ARTWORK_STORAGE_KEY, FAVORITES_STORAGE_KEY, LIBRARY_STORAGE_PREFIX } from './constants';
import type { ArtworkRecord, FavoriteRecord } from './types';
import { LIBRARY_SCHEMA_VERSION, LibraryError } from './types';

const getWebStorage = (): Storage => {
  try {
    const storage = window.localStorage;

    if (storage) return storage;
  } catch {
    // access itself can throw when storage is disabled
  }

  throw new LibraryError('unavailable');
};

const isQuotaError = (error: unknown): boolean =>
  error instanceof DOMException &&
  (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22);

const readList = (key: string): unknown[] => {
  let raw: null | string;

  try {
    raw = getWebStorage().getItem(key);
  } catch (error) {
    if (error instanceof LibraryError) throw error;

    throw new LibraryError('unavailable');
  }

  if (!raw) return [];

  try {
    const value = JSON.parse(raw);

    return Array.isArray(value) ? value : [];
  } catch {
    console.warn(`My Assets: ignoring unreadable ${key}`);

    return [];
  }
};

const writeList = (key: string, list: unknown[]): void => {
  const storage = getWebStorage();

  try {
    if (list.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(list));
  } catch (error) {
    throw new LibraryError(isQuotaError(error) ? 'quota' : 'unavailable');
  }
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

export const isFavoriteRecord = (value: unknown): value is FavoriteRecord => {
  if (!isObject(value) || value.version !== LIBRARY_SCHEMA_VERSION || !isFiniteNumber(value.addedAt)) return false;

  if (value.kind === 'builtin') return isNonEmptyString(value.key) && /^[\w-]+\/[\w.-]+$/.test(value.key);

  if (value.kind === 'np') return isNonEmptyString(value.id) && isNonEmptyString(value.bucket);

  return false;
};

export const isArtworkRecord = (value: unknown): value is ArtworkRecord => {
  if (!isObject(value) || value.version !== LIBRARY_SCHEMA_VERSION) return false;

  const { bounds } = value;

  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.name) &&
    isNonEmptyString(value.nameKey) &&
    isNonEmptyString(value.markup) &&
    isFiniteNumber(value.createdAt) &&
    isObject(bounds) &&
    isFiniteNumber(bounds.x) &&
    isFiniteNumber(bounds.y) &&
    isFiniteNumber(bounds.width) &&
    isFiniteNumber(bounds.height) &&
    bounds.width >= 0 &&
    bounds.height >= 0
  );
};

/** Favorites of every account on this profile, newest first */
export const readFavorites = (): FavoriteRecord[] => readList(FAVORITES_STORAGE_KEY).filter(isFavoriteRecord);

/** Saved artwork, newest first */
export const readArtwork = (): ArtworkRecord[] => readList(ARTWORK_STORAGE_KEY).filter(isArtworkRecord);

/** @throws LibraryError `quota` or `unavailable`; nothing is written then */
export const writeFavorites = (favorites: FavoriteRecord[]): void => writeList(FAVORITES_STORAGE_KEY, favorites);

/** @throws LibraryError `quota` or `unavailable`; nothing is written then */
export const writeArtwork = (artwork: ArtworkRecord[]): void => writeList(ARTWORK_STORAGE_KEY, artwork);

export const isLibraryStorageKey = (key: null | string): boolean =>
  key === null || key.startsWith(LIBRARY_STORAGE_PREFIX);

/**
 * Removes every library key of this profile: favorites of all accounts, saved artwork and the
 * bucket salt. Other app data, documents and the icon history stay.
 */
export const clearLibraryStorage = (): void => {
  const storage = getWebStorage();
  const keys: string[] = [];

  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);

    if (key?.startsWith(LIBRARY_STORAGE_PREFIX)) keys.push(key);
  }

  keys.forEach((key) => storage.removeItem(key));
};

/** Reads or creates a library value outside the lists (the salt) */
export const readOrCreateValue = (key: string, create: () => string): string => {
  const storage = getWebStorage();
  const value = storage.getItem(key);

  if (value) return value;

  const created = create();

  try {
    storage.setItem(key, created);
  } catch (error) {
    throw new LibraryError(isQuotaError(error) ? 'quota' : 'unavailable');
  }

  return created;
};

export const readValue = (key: string): null | string => getWebStorage().getItem(key);
