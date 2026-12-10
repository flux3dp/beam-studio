import { openIdbBackend, probeBackend } from './backend';
import { ALL_STORE_NAMES, STORE_NAMES } from './constants';

/**
 * Just enough of IndexedDB for the adapter: requests answer on a later task, a transaction commits
 * once a task passes with no request pending (as browsers auto-commit), and an abort drops its
 * changes. jsdom has no IndexedDB and no package for it is installed.
 */
class FakeRequest<T = unknown> {
  error: unknown = null;
  onblocked: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onsuccess: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
  result: T | undefined;
}

type Data = Map<string, { keyPath?: string; rows: Map<string, unknown> }>;

const later = (fn: () => void) => setTimeout(fn, 0);

class FakeTransaction {
  error: unknown = null;
  oncomplete: (() => void) | null = null;
  onabort: (() => void) | null = null;
  private pending = 0;
  private finished = false;
  private working: Data;

  constructor(private db: FakeDatabase) {
    this.working = new Map([...db.data].map(([name, store]) => [name, { ...store, rows: new Map(store.rows) }]));
    this.checkCommit();
  }

  private checkCommit() {
    later(() => {
      if (this.finished || this.pending > 0) return;

      this.finished = true;
      this.db.data = this.working;
      this.oncomplete?.();
    });
  }

  private request<T>(op: () => T) {
    const request = new FakeRequest<T>();

    this.pending += 1;
    later(() => {
      this.pending -= 1;

      if (this.finished) return;

      request.result = op();
      request.onsuccess?.();
      this.checkCommit();
    });

    return request;
  }

  abort() {
    if (this.finished) throw new Error('InvalidStateError');

    this.finished = true;
    later(() => this.onabort?.());
  }

  objectStore(name: string) {
    const store = this.working.get(name)!;

    return {
      clear: () => this.request(() => store.rows.clear()),
      delete: (key: string) => this.request(() => store.rows.delete(key)),
      get: (key: string) => this.request(() => store.rows.get(key)),
      getAll: () => this.request(() => [...store.rows.values()]),
      put: (value: Record<string, string>, key?: string) =>
        this.request(() => store.rows.set(store.keyPath ? value[store.keyPath] : key!, value)),
    };
  }
}

class FakeDatabase {
  data: Data = new Map();
  onversionchange: (() => void) | null = null;
  objectStoreNames = { contains: (name: string) => this.data.has(name) };

  close() {}

  createObjectStore(name: string, options?: { keyPath?: string }) {
    this.data.set(name, { keyPath: options?.keyPath, rows: new Map() });
  }

  transaction() {
    return new FakeTransaction(this);
  }
}

const createFactory = ({ failOpen = false } = {}) => {
  const databases = new Map<string, FakeDatabase>();
  const factory = {
    open: (name: string) => {
      const request = new FakeRequest<FakeDatabase>();

      later(() => {
        if (failOpen) {
          request.error = new Error('denied');
          request.onerror?.();

          return;
        }

        const isNew = !databases.has(name);

        if (isNew) databases.set(name, new FakeDatabase());

        request.result = databases.get(name);

        if (isNew) request.onupgradeneeded?.();

        request.onsuccess?.();
      });

      return request;
    },
  };

  return { databases, factory: factory as unknown as IDBFactory };
};

describe('IndexedDB backend', () => {
  it('creates every store, with key paths for the metadata stores', async () => {
    const { databases, factory } = createFactory();

    await openIdbBackend(factory);

    const [db] = [...databases.values()];

    expect([...db.data.keys()].sort()).toEqual([...ALL_STORE_NAMES].sort());
    expect(db.data.get(STORE_NAMES.drafts)!.keyPath).toBe('id');
    expect(db.data.get(STORE_NAMES.payloads)!.keyPath).toBeUndefined();
  });

  it('commits what one transaction wrote, and answers reads from the next one', async () => {
    const { factory } = createFactory();
    const backend = await openIdbBackend(factory);

    await expect(
      backend.run('readwrite', async (tx) => {
        await tx.store(STORE_NAMES.drafts).put({ id: 'd1', revision: 1 });
        await tx.store(STORE_NAMES.settings).put({ retention: 'keep' }, 'settings');

        return 'done';
      }),
    ).resolves.toBe('done');

    await expect(
      backend.run('readonly', async (tx) => ({
        drafts: await tx.store(STORE_NAMES.drafts).getAll(),
        settings: await tx.store(STORE_NAMES.settings).get('settings'),
      })),
    ).resolves.toEqual({ drafts: [{ id: 'd1', revision: 1 }], settings: { retention: 'keep' } });
  });

  it('aborts the whole transaction when its work throws', async () => {
    const { factory } = createFactory();
    const backend = await openIdbBackend(factory);

    await expect(
      backend.run('readwrite', async (tx) => {
        await tx.store(STORE_NAMES.drafts).put({ id: 'd1' });
        throw new Error('generation moved on');
      }),
    ).rejects.toThrow('generation moved on');

    await expect(backend.run('readonly', (tx) => tx.store(STORE_NAMES.drafts).getAll())).resolves.toEqual([]);
  });

  it('probes with a real Blob and leaves nothing behind', async () => {
    const { databases, factory } = createFactory();
    const backend = await openIdbBackend(factory);

    await expect(probeBackend(backend)).resolves.toBeUndefined();
    expect([...databases.values()][0].data.get(STORE_NAMES.payloads)!.rows.size).toBe(0);
  });

  it('rejects when the browser refuses the database', async () => {
    await expect(openIdbBackend(createFactory({ failOpen: true }).factory)).rejects.toThrow('denied');
  });
});
