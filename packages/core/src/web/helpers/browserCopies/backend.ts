import { readBlobBytes } from './bytes';
import { ALL_STORE_NAMES, DB_NAME, DB_VERSION, STORE_NAMES } from './constants';
import type { StoreName } from './constants';
import { BrowserCopiesError, ERROR_CODES } from './types';

export interface TxStore {
  clear(): Promise<void>;
  delete(key: string): Promise<void>;
  get<T>(key: string): Promise<T | undefined>;
  getAll<T>(): Promise<T[]>;
  /** `key` for the stores without a key path (settings, payloads, tombstones) */
  put<T>(value: T, key?: string): Promise<void>;
}

export interface Tx {
  store(name: StoreName): TxStore;
}

/**
 * One transaction over every store. Everything `fn` does commits together or not at all: a thrown
 * error aborts the whole transaction. `fn` must only await the transaction's own requests — any
 * other await (a Blob read, a digest) lets the browser commit early, so do that work before.
 */
export interface Backend {
  close(): void;
  run<T>(mode: 'readonly' | 'readwrite', fn: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Stores whose records carry their own key */
const KEY_PATH_STORES = new Set<StoreName>([STORE_NAMES.drafts, STORE_NAMES.recents]);

const promisify = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const wrapStore = (store: IDBObjectStore): TxStore => ({
  clear: async () => {
    await promisify(store.clear());
  },
  delete: async (key) => {
    await promisify(store.delete(key));
  },
  get: async <T>(key: string) => (await promisify(store.get(key))) as T | undefined,
  getAll: async <T>() => (await promisify(store.getAll())) as T[],
  put: async (value, key) => {
    await promisify(key === undefined ? store.put(value) : store.put(value, key));
  },
});

const openDatabase = (factory: IDBFactory): Promise<IDBDatabase> =>
  new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;

    try {
      request = factory.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);

      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;

      ALL_STORE_NAMES.forEach((name) => {
        if (db.objectStoreNames.contains(name)) return;

        if (KEY_PATH_STORES.has(name)) db.createObjectStore(name, { keyPath: 'id' });
        else db.createObjectStore(name);
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new BrowserCopiesError(ERROR_CODES.unavailable, 'database blocked'));
  });

export const openIdbBackend = async (factory: IDBFactory): Promise<Backend> => {
  const db = await openDatabase(factory);

  // another tab upgrading or deleting the database must not wait on this one
  db.onversionchange = () => db.close();

  return {
    close: () => db.close(),
    run: <T>(mode: 'readonly' | 'readwrite', fn: (tx: Tx) => Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        let transaction: IDBTransaction;

        try {
          transaction = db.transaction(ALL_STORE_NAMES, mode);
        } catch (error) {
          reject(error);

          return;
        }

        let result: T;
        let failure: unknown = null;

        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('transaction aborted'));
        fn({ store: (name) => wrapStore(transaction.objectStore(name)) }).then(
          (value) => {
            result = value;
          },
          (error) => {
            failure = error;

            try {
              transaction.abort();
            } catch {
              // already finishing: onabort or oncomplete reports it
            }
          },
        );
      }),
  };
};

/**
 * Opening a database does not prove it can hold anything (private modes, blocked storage, Blob
 * support): write a real Blob, read it back and delete it.
 */
export const probeBackend = async (backend: Backend): Promise<void> => {
  const key = `probe:${Date.now()}:${Math.random()}`;
  const bytes = new Uint8Array([66, 101, 97, 109]);

  await backend.run('readwrite', (tx) => tx.store(STORE_NAMES.payloads).put({ blob: new Blob([bytes]) }, key));

  try {
    const record = await backend.run('readonly', (tx) => tx.store(STORE_NAMES.payloads).get<{ blob: Blob }>(key));

    if (!record?.blob) throw new BrowserCopiesError(ERROR_CODES.unavailable, 'probe not readable');

    const read = await readBlobBytes(record.blob);

    if (read.length !== bytes.length || read.some((value, index) => value !== bytes[index])) {
      throw new BrowserCopiesError(ERROR_CODES.unavailable, 'probe mismatch');
    }
  } finally {
    await backend.run('readwrite', (tx) => tx.store(STORE_NAMES.payloads).delete(key));
  }
};
