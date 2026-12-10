/**
 * Storage for job history: an IndexedDB database shared by every tab of the app (desktop tabs share one
 * session, web tabs one origin). Each `run` is one transaction, so a record, its files and the machine
 * pointer are published together or not at all. The in-memory backend has the same semantics and is
 * what the specs run against.
 */
export type StoreName = 'assets' | 'meta' | 'pointers' | 'records';

const STORE_NAMES: StoreName[] = ['assets', 'meta', 'pointers', 'records'];

export interface Tx {
  clear: (store: StoreName) => Promise<void>;
  delete: (store: StoreName, key: string) => Promise<void>;
  get: <T>(store: StoreName, key: string) => Promise<T | undefined>;
  getAll: <T>(store: StoreName) => Promise<T[]>;
  getAllKeys: (store: StoreName) => Promise<string[]>;
  put: (store: StoreName, key: string, value: unknown) => Promise<void>;
}

export interface Backend {
  /** Removes the whole database (profile reset) */
  destroy: () => Promise<void>;
  /**
   * Runs `fn` in one transaction. Only await `tx` calls inside it: IndexedDB commits a transaction
   * as soon as it has nothing left to do, so other awaits (hashing, reading a blob) belong before it.
   */
  run: <R>(mode: 'readonly' | 'readwrite', fn: (tx: Tx) => Promise<R>) => Promise<R>;
}

export const DB_NAME = 'beam-studio-job-history';

const DB_VERSION = 1;

const promisify = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export const createIdbBackend = (factory: IDBFactory): Backend => {
  let dbPromise: null | Promise<IDBDatabase> = null;

  const open = (): Promise<IDBDatabase> => {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = factory.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;

          STORE_NAMES.forEach((name) => {
            if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
          });
        };
        request.onsuccess = () => {
          const db = request.result;

          // another tab deleting the database (profile reset) must not be blocked by this one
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
          reject(new Error('Job history database is blocked'));
        };
      });
    }

    return dbPromise;
  };

  return {
    destroy: async () => {
      if (dbPromise) {
        try {
          (await dbPromise).close();
        } catch {
          // never opened: nothing to close
        }
        dbPromise = null;
      }

      await new Promise<void>((resolve, reject) => {
        const request = factory.deleteDatabase(DB_NAME);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
        // the other tabs close on versionchange; a reload follows the reset anyway
        request.onblocked = () => resolve();
      });
    },
    run: async (mode, fn) => {
      const db = await open();
      const transaction = db.transaction(STORE_NAMES, mode);
      const done = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error('Job history transaction aborted'));
      });
      const tx: Tx = {
        clear: async (store) => {
          await promisify(transaction.objectStore(store).clear());
        },
        delete: async (store, key) => {
          await promisify(transaction.objectStore(store).delete(key));
        },
        get: (store, key) => promisify(transaction.objectStore(store).get(key)),
        getAll: (store) => promisify(transaction.objectStore(store).getAll()),
        getAllKeys: async (store) => (await promisify(transaction.objectStore(store).getAllKeys())) as string[],
        put: async (store, key, value) => {
          await promisify(transaction.objectStore(store).put(value, key));
        },
      };

      let result: Awaited<ReturnType<typeof fn>>;

      try {
        result = await fn(tx);
      } catch (error) {
        try {
          transaction.abort();
        } catch {
          // already finished
        }
        done.catch(() => {});
        throw error;
      }

      // a quota error surfaces here, when the transaction commits
      await done;

      return result;
    },
  };
};

export interface MemoryBackendOptions {
  /** Lets a spec refuse a write, e.g. a quota error for a file */
  rejectPut?: (store: StoreName, key: string, value: unknown) => Error | null;
}

/** Same transaction semantics in memory: writes are serialized and a throw discards them all */
export const createMemoryBackend = ({ rejectPut }: MemoryBackendOptions = {}): Backend & {
  dump: () => Record<StoreName, Map<string, unknown>>;
} => {
  let data = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map<string, unknown>()])) as Record<
    StoreName,
    Map<string, unknown>
  >;
  let queue: Promise<unknown> = Promise.resolve();

  const run = async <R>(mode: 'readonly' | 'readwrite', fn: (tx: Tx) => Promise<R>): Promise<R> => {
    const exec = async (): Promise<R> => {
      const draft = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map(data[name])])) as typeof data;
      const assertWritable = () => {
        if (mode === 'readonly') throw new Error('readonly transaction');
      };
      const tx: Tx = {
        clear: async (store) => {
          assertWritable();
          draft[store].clear();
        },
        delete: async (store, key) => {
          assertWritable();
          draft[store].delete(key);
        },
        get: async <T>(store: StoreName, key: string) => draft[store].get(key) as T | undefined,
        getAll: async <T>(store: StoreName) => [...draft[store].values()] as T[],
        getAllKeys: async (store) => [...draft[store].keys()],
        put: async (store, key, value) => {
          assertWritable();

          const error = rejectPut?.(store, key, value);

          if (error) throw error;

          draft[store].set(key, value);
        },
      };
      const result = await fn(tx);

      if (mode === 'readwrite') data = draft;

      return result;
    };
    const next = queue.then(exec, exec);

    queue = next.catch(() => {});

    return next;
  };

  return {
    destroy: async () => {
      data = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map<string, unknown>()])) as typeof data;
    },
    dump: () => data,
    run,
  };
};
