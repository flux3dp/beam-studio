import { renameSymbolFile } from '@core/app/svgedit/symbolDef/library/symbolFile';
import type { ISymbolLibrary, SymbolLibraryEntry, SymbolLibraryItem } from '@core/interfaces/ISymbolLibrary';

/**
 * The web symbol library (docs/prd/symbol.md §5.9): IndexedDB, with BroadcastChannel telling the
 * other pages of the app about changes. Browsers may still clear it (site data, PWA uninstall,
 * private mode), so the drawer reminds the user to export a backup.
 */

const DB_NAME = 'beam-studio-symbol-library';
const STORE = 'symbols';
const CHANNEL = 'symbol-library';

type Record = SymbolLibraryItem & { updatedAt: number };

let dbPromise: null | Promise<IDBDatabase> = null;

const openDb = (): Promise<IDBDatabase> => {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
};

const run = async <T>(mode: IDBTransaction['mode'], action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));

    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};

const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);

channel?.addEventListener('message', () => listeners.forEach((listener) => listener()));

const notify = (ids: string[]): void => {
  listeners.forEach((listener) => listener());
  channel?.postMessage({ ids });
};

let persistAsked = false;

/** asks once that the browser keeps the data; a refusal is what the backup reminder is for */
const askPersist = (): void => {
  if (persistAsked) return;

  persistAsked = true;
  navigator.storage?.persist?.().catch(() => {});
};

const getRecord = (id: string) => run<Record | undefined>('readonly', (store) => store.get(id));

const symbolLibrary: ISymbolLibrary = {
  get: async (id) => (await getRecord(id))?.content ?? null,
  list: async (): Promise<SymbolLibraryEntry[]> => {
    const records = await run<Record[]>('readonly', (store) => store.getAll());

    return records.map(({ id, name, thumbnail, updatedAt }) => ({ id, name, thumbnail, updatedAt }));
  },
  put: async (item) => {
    askPersist();
    await run('readwrite', (store) => store.put({ ...item, updatedAt: Date.now() }));
    notify([item.id]);
  },
  remove: async (id) => {
    await run('readwrite', (store) => store.delete(id));
    notify([id]);
  },
  rename: async (id, name) => {
    const record = await getRecord(id);

    if (!record) return;

    await symbolLibrary.put({ ...record, content: renameSymbolFile(record.content, name), name });
  },
  subscribe: (onChange) => {
    listeners.add(onChange);

    return () => listeners.delete(onChange);
  },
};

export default symbolLibrary;
