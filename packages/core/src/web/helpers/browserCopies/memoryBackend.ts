import type { Backend, Tx } from './backend';
import { ALL_STORE_NAMES, STORE_NAMES } from './constants';
import type { StoreName } from './constants';

type Tables = Record<StoreName, Map<string, unknown>>;

const KEY_PATH_STORES = new Set<StoreName>([STORE_NAMES.drafts, STORE_NAMES.recents]);

const cloneTables = (tables: Tables): Tables =>
  Object.fromEntries(ALL_STORE_NAMES.map((name) => [name, new Map(tables[name])])) as Tables;

export interface MemoryBackend extends Backend {
  /** Fail the next read-write transaction with `error` once `fn` has run, as a browser abort would */
  failNextWrite(error: unknown): void;
  tables: () => Tables;
}

/**
 * The Backend contract without IndexedDB, for specs (jsdom has none): transactions run one at a
 * time, and a read-write one commits all of its changes or none of them.
 */
export const createMemoryBackend = (): MemoryBackend => {
  let tables = Object.fromEntries(ALL_STORE_NAMES.map((name) => [name, new Map()])) as Tables;
  let queue: Promise<unknown> = Promise.resolve();
  let pendingFailure: unknown = null;

  const run = <T>(mode: 'readonly' | 'readwrite', fn: (tx: Tx) => Promise<T>): Promise<T> => {
    const next = queue.then(async () => {
      const working = cloneTables(tables);
      const tx: Tx = {
        store: (name) => ({
          clear: async () => {
            working[name].clear();
          },
          delete: async (key) => {
            working[name].delete(key);
          },
          get: async <V>(key: string) => working[name].get(key) as undefined | V,
          getAll: async <V>() => [...working[name].values()] as V[],
          put: async (value, key) => {
            if (mode === 'readonly') throw new Error('read-only transaction');

            const id = KEY_PATH_STORES.has(name) ? (value as { id: string }).id : key;

            working[name].set(id!, value);
          },
        }),
      };
      const result = await fn(tx);

      if (mode === 'readwrite') {
        if (pendingFailure) {
          const failure = pendingFailure;

          pendingFailure = null;
          throw failure;
        }

        tables = working;
      }

      return result;
    });

    queue = next.catch(() => {});

    return next;
  };

  return {
    close: () => {},
    failNextWrite: (error) => {
      pendingFailure = error;
    },
    run,
    tables: () => tables,
  };
};
