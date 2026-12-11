import type { ThumbnailImages } from './renderExampleThumbnail';

/**
 * Pictures of the machine examples, drawn once and kept across sessions. One record per example
 * path (several models share a file); the record says which bytes and which renderer drew it, so
 * a changed file or a new renderer draws again. IndexedDB, shared by every tab of the app, keeps
 * the blobs out of localStorage.
 */
export interface CachedThumbnail extends ThumbnailImages {
  /** sha-256 (hex) of the example bytes the pictures were drawn from */
  checksum: string;
  /** `THUMBNAIL_RENDER_VERSION` of the renderer that drew them */
  renderVersion: number;
  /** When a card last showed it (ms), for evicting the least recently used */
  usedAt: number;
}

export interface ThumbnailCache {
  get: (path: string) => Promise<CachedThumbnail | undefined>;
  /** Stores the record, then evicts the least recently used beyond `MAX_THUMBNAIL_ENTRIES` */
  put: (path: string, record: CachedThumbnail) => Promise<void>;
}

export const THUMBNAIL_DB_NAME = 'beam-studio-example-thumbnails';

const STORE_NAME = 'thumbnails';

/** Twice the starters that ship (one per model): a bound, not a working set */
export const MAX_THUMBNAIL_ENTRIES = 16;

/** A record larger than this is drawn again next time instead of being stored */
export const MAX_THUMBNAIL_RECORD_BYTES = 1024 * 1024;

/** Keys to remove so that at most `max` remain, least recently used first */
export const pickEvictions = (entries: Array<{ path: string; usedAt: number }>, max: number): string[] =>
  [...entries]
    .sort((a, b) => a.usedAt - b.usedAt)
    .slice(0, Math.max(0, entries.length - max))
    .map(({ path }) => path);

const promisify = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export const createIdbThumbnailCache = (factory: IDBFactory): ThumbnailCache => {
  let dbPromise: null | Promise<IDBDatabase> = null;

  const open = (): Promise<IDBDatabase> => {
    dbPromise ??= new Promise((resolve, reject) => {
      const request = factory.open(THUMBNAIL_DB_NAME, 1);

      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => {
        const db = request.result;

        // another tab deleting the database must not be blocked by this one
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('Example thumbnail database is blocked'));
      };
    });

    return dbPromise;
  };

  /** One transaction; only IndexedDB requests may be awaited inside `fn` */
  const run = async <T>(mode: 'readonly' | 'readwrite', fn: (store: IDBObjectStore) => Promise<T>): Promise<T> => {
    const transaction = (await open()).transaction(STORE_NAME, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Example thumbnail transaction aborted'));
    });
    let result: T;

    try {
      result = await fn(transaction.objectStore(STORE_NAME));
    } catch (error) {
      done.catch(() => {});

      try {
        transaction.abort();
      } catch {
        // already finished
      }

      throw error;
    }

    // a quota error surfaces here, when the transaction commits
    await done;

    return result;
  };

  return {
    get: (path) => run('readonly', (store) => promisify(store.get(path) as IDBRequest<CachedThumbnail | undefined>)),
    put: (path, record) =>
      run('readwrite', async (store) => {
        await promisify(store.put(record, path));

        const paths = (await promisify(store.getAllKeys())) as string[];

        if (paths.length <= MAX_THUMBNAIL_ENTRIES) return;

        const records = (await promisify(store.getAll())) as CachedThumbnail[];

        pickEvictions(
          paths.map((key, i) => ({ path: key, usedAt: records[i].usedAt })),
          MAX_THUMBNAIL_ENTRIES,
        ).forEach((key) => store.delete(key));
      }),
  };
};

/** The same contract in memory, for specs */
export const createMemoryThumbnailCache = (): ThumbnailCache & { records: Map<string, CachedThumbnail> } => {
  const records = new Map<string, CachedThumbnail>();

  return {
    get: async (path) => records.get(path),
    put: async (path, record) => {
      records.set(path, record);
      pickEvictions(
        [...records].map(([key, { usedAt }]) => ({ path: key, usedAt })),
        MAX_THUMBNAIL_ENTRIES,
      ).forEach((key) => records.delete(key));
    },
    records,
  };
};

let cache: null | ThumbnailCache | undefined;

/** Specs inject a cache; `null` stands for a browser without IndexedDB, where nothing is kept */
export const setThumbnailCache = (value: null | ThumbnailCache | undefined): void => {
  cache = value;
};

export const getThumbnailCache = (): null | ThumbnailCache => {
  if (cache === undefined) {
    cache = typeof indexedDB === 'undefined' ? null : createIdbThumbnailCache(indexedDB);
  }

  return cache;
};
