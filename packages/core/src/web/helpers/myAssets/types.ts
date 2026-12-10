/**
 * Elements > My Assets: the records kept on this device (docs/prd/favorites-and-my-assets.md, Data
 * contracts). Nothing here holds account ids, tokens, layer settings or downloaded icon bytes.
 */

export const LIBRARY_SCHEMA_VERSION = 1;

/** A built-in icon kept by its canonical `folder/file` key; its name and picture resolve at display */
export interface BuiltinFavorite {
  addedAt: number;
  key: string;
  kind: 'builtin';
  version: typeof LIBRARY_SCHEMA_VERSION;
}

/**
 * An online (Noun Project) icon kept as a reference only, visible to the account whose local
 * bucket it carries; the artwork is fetched through the authenticated service on each insert.
 */
export interface OnlineFavorite {
  addedAt: number;
  bucket: string;
  id: string;
  kind: 'np';
  version: typeof LIBRARY_SCHEMA_VERSION;
}

export type FavoriteRecord = BuiltinFavorite | OnlineFavorite;

/** What a favorite toggle names: a built-in key, or an online icon id */
export type FavoriteTarget = { id: string; kind: 'np' } | { key: string; kind: 'builtin' };

/** Bounds of saved artwork in scene units (10 per mm), as it was on the canvas it came from */
export interface ArtworkBounds {
  height: number;
  width: number;
  x: number;
  y: number;
}

/** A vector selection saved as a reusable, independent copy */
export interface ArtworkRecord {
  bounds: ArtworkBounds;
  createdAt: number;
  id: string;
  /** The validated vector fragment: one root element, no ids, data attributes or references */
  markup: string;
  name: string;
  /** Trimmed, NFC-normalized, lower-cased name: unique among the saved artwork of the profile */
  nameKey: string;
  version: typeof LIBRARY_SCHEMA_VERSION;
}

export type LibraryErrorCode =
  /** A count limit is reached */
  | 'full'
  | 'name_length'
  | 'name_taken'
  /** The fragment, or the library with it, is over its byte budget */
  | 'oversize'
  /** The browser refused the write for lack of space */
  | 'quota'
  /** Web Storage cannot be read or written at all */
  | 'unavailable';

export class LibraryError extends Error {
  code: LibraryErrorCode;

  constructor(code: LibraryErrorCode) {
    super(`My Assets library: ${code}`);
    this.name = 'LibraryError';
    this.code = code;
  }
}
