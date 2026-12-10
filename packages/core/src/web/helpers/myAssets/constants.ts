/** Every key of the library starts with this, so clearing it never touches other app data */
export const LIBRARY_STORAGE_PREFIX = 'beam-studio-library/';
export const FAVORITES_STORAGE_KEY = `${LIBRARY_STORAGE_PREFIX}favorites`;
export const ARTWORK_STORAGE_KEY = `${LIBRARY_STORAGE_PREFIX}artwork`;
/** Random per-profile salt for the local account buckets of online favorites */
export const SALT_STORAGE_KEY = `${LIBRARY_STORAGE_PREFIX}salt`;

export const MAX_FAVORITES = 200;
export const MAX_ARTWORK = 100;
/** Encoded (UTF-8) size of one saved fragment */
export const MAX_FRAGMENT_BYTES = 1024 * 1024;
/** Encoded size of all saved artwork together */
export const MAX_LIBRARY_BYTES = 20 * 1024 * 1024;
/** Grapheme clusters in a saved artwork name */
export const MAX_NAME_LENGTH = 60;
