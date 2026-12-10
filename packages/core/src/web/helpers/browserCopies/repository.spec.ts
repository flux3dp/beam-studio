import { MAX_PAYLOAD_BYTES, MAX_RECENTS, MiB, STORE_NAMES } from './constants';
import { createMemoryBackend } from './memoryBackend';
import type { MemoryBackend } from './memoryBackend';
import { createRepository, planEviction } from './repository';
import type { DraftMeta, RecentMeta } from './types';
import { BrowserCopiesError } from './types';

const draftMeta = (overrides: Partial<DraftMeta> = {}): DraftMeta => ({
  byteCount: 4,
  digest: 'fnv1a:0',
  id: 'draft-a',
  name: null,
  parentRecentId: null,
  revision: 1,
  updatedAt: 1000,
  workarea: 'fbm1',
  ...overrides,
});

const recentInput = (overrides: Record<string, unknown> = {}) => ({
  blob: new Blob(['Beam']),
  byteCount: 4,
  digest: 'fnv1a:1',
  name: 'Tags',
  thumbnail: null,
  workarea: 'fbm1',
  ...overrides,
});

const expectCode = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toBeInstanceOf(BrowserCopiesError);
  await expect(promise).rejects.toMatchObject({ code });
};

describe('browser copies repository', () => {
  let backend: MemoryBackend;
  let ids: number;
  let time: number;
  let repo: ReturnType<typeof createRepository>;

  beforeEach(() => {
    backend = createMemoryBackend();
    ids = 0;
    time = 1000;
    repo = createRepository(backend, {
      newId: () => {
        ids += 1;

        return `id-${ids}`;
      },
      now: () => time,
    });
  });

  const keep = async () => (await repo.chooseRetention('keep')).clearGeneration;

  describe('retention', () => {
    it('starts undecided and stores nothing until the user opts in', async () => {
      const { drafts, recents, settings } = await repo.loadSnapshot();

      expect(settings).toEqual({ clearGeneration: 0, retention: null, schemaVersion: 1 });
      expect(drafts).toEqual([]);
      expect(recents).toEqual([]);
      await expectCode(repo.putDraft({ blob: new Blob(['Beam']), generation: 0, meta: draftMeta() }), 'off');
      await expectCode(repo.saveRecent({ generation: 0, recent: recentInput() }), 'off');
      expect(backend.tables()[STORE_NAMES.payloads].size).toBe(0);
    });

    it('Skip remembers only the preference', async () => {
      await repo.chooseRetention('skip');

      const tables = backend.tables();

      expect(tables[STORE_NAMES.settings].get('settings')).toMatchObject({ retention: 'skip' });
      expect(tables[STORE_NAMES.drafts].size + tables[STORE_NAMES.recents].size).toBe(0);
      expect(tables[STORE_NAMES.payloads].size).toBe(0);
    });
  });

  describe('drafts', () => {
    it('keeps the latest complete revision of a draft, with its bytes apart from the metadata', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam1']), generation, meta: draftMeta({ revision: 1 }) });
      await repo.putDraft({ blob: new Blob(['Beam2']), generation, meta: draftMeta({ revision: 2, updatedAt: 2000 }) });

      const { drafts } = await repo.loadSnapshot();

      expect(drafts).toEqual([draftMeta({ revision: 2, updatedAt: 2000 })]);
      // lists carry metadata only
      expect(drafts[0]).not.toHaveProperty('blob');

      const { blob, meta } = await repo.readCopy('draft', 'draft-a');

      expect(meta.revision).toBe(2);
      expect(blob.size).toBe(5);
    });

    it('keeps two writers apart: neither overwrites the other', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ id: 'tab-1' }) });
      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ id: 'tab-2', updatedAt: 3000 }) });

      expect((await repo.loadSnapshot()).drafts.map(({ id }) => id)).toEqual(['tab-2', 'tab-1']);
    });

    it('refuses a write from a tab that read the settings before a clear, even after it wakes', async () => {
      const generation = await keep();

      await repo.turnOffAndClear();
      await repo.chooseRetention('keep');

      await expectCode(repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta() }), 'cleared');
      expect((await repo.loadSnapshot()).drafts).toEqual([]);
    });

    it('a discarded draft cannot be brought back by its (suspended) writer', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta() });
      await repo.discardDraft('draft-a');
      await expectCode(
        repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ revision: 2 }) }),
        'discarded',
      );

      expect((await repo.loadSnapshot()).drafts).toEqual([]);
    });

    it('rejects a project over the per-file limit before touching the store', async () => {
      const generation = await keep();

      await expectCode(
        repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ byteCount: MAX_PAYLOAD_BYTES + 1 }) }),
        'oversize',
      );
    });

    it('evicts least recently used recents for space but never an unsaved draft', async () => {
      const generation = await keep();

      await repo.saveRecent({ generation, recent: recentInput({ byteCount: 30 * MiB }) });
      time = 2000;
      await repo.saveRecent({ generation, recent: recentInput({ byteCount: 30 * MiB, name: 'Newer' }) });
      await repo.putDraft({
        blob: new Blob(['Beam']),
        generation,
        meta: draftMeta({ byteCount: 30 * MiB, id: 'old' }),
      });

      // 30 + 30 + 30 + 20 > 100: the oldest recent goes, the drafts stay
      const { evicted } = await repo.putDraft({
        blob: new Blob(['Beam']),
        generation,
        meta: draftMeta({ byteCount: 20 * MiB, id: 'new' }),
      });

      expect(evicted).toEqual(['id-1']);

      const { drafts, recents } = await repo.loadSnapshot();

      expect(drafts.map(({ id }) => id).sort()).toEqual(['new', 'old']);
      expect(recents.map(({ name }) => name)).toEqual(['Newer']);
      expect(backend.tables()[STORE_NAMES.payloads].has('recent:id-1')).toBe(false);
    });

    it('fails as full, changing nothing, when only drafts are left to evict', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ byteCount: 45 * MiB, id: 'a' }) });
      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ byteCount: 45 * MiB, id: 'b' }) });

      await expectCode(
        repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ byteCount: 20 * MiB, id: 'c' }) }),
        'quota',
      );
      expect((await repo.loadSnapshot()).drafts.map(({ id }) => id).sort()).toEqual(['a', 'b']);
    });

    it('an aborted transaction keeps the previous complete version', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam1']), generation, meta: draftMeta({ revision: 1 }) });
      backend.failNextWrite(new DOMException('quota', 'QuotaExceededError'));
      await expect(
        repo.putDraft({ blob: new Blob(['Beam22']), generation, meta: draftMeta({ revision: 2 }) }),
      ).rejects.toThrow();

      const { blob, meta } = await repo.readCopy('draft', 'draft-a');

      expect(meta.revision).toBe(1);
      expect(blob.size).toBe(5);
    });

    it('a restored writer retires its source once its first checkpoint commits', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ id: 'source', revision: 4 }) });
      await repo.putDraft({
        blob: new Blob(['Beam']),
        generation,
        meta: draftMeta({ id: 'fork' }),
        transfer: { id: 'source', revision: 4 },
      });

      expect((await repo.loadSnapshot()).drafts.map(({ id }) => id)).toEqual(['fork']);
    });

    it('never deletes a source another writer has moved on since it was restored', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ id: 'source', revision: 5 }) });
      await repo.putDraft({
        blob: new Blob(['Beam']),
        generation,
        meta: draftMeta({ id: 'fork' }),
        transfer: { id: 'source', revision: 4 },
      });

      expect((await repo.loadSnapshot()).drafts.map(({ id }) => id).sort()).toEqual(['fork', 'source']);
    });

    it('retires a draft for a cloud upload only up to the uploaded revision', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ revision: 6 }) });

      await expect(repo.retireDraft('draft-a', 5)).resolves.toBe(false);
      await expect(repo.retireDraft('draft-a', 6)).resolves.toBe(true);
      expect((await repo.loadSnapshot()).drafts).toEqual([]);
    });
  });

  describe('recents', () => {
    it('two opened files with the same name are two identities', async () => {
      const generation = await keep();

      const first = await repo.saveRecent({ generation, recent: recentInput() });
      const second = await repo.saveRecent({ generation, recent: recentInput() });

      expect(first.id).not.toBe(second.id);
      expect((await repo.loadSnapshot()).recents).toHaveLength(2);
    });

    it('a save updates its recent and retires exactly the handed-off revision in one transaction', async () => {
      const generation = await keep();
      const opened = await repo.saveRecent({ generation, recent: recentInput() });

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ revision: 3 }) });
      time = 5000;

      const saved = await repo.saveRecent({
        generation,
        recent: recentInput({ baseRevision: opened.revision, byteCount: 6, id: opened.id }),
        retireDraft: { id: 'draft-a', upToRevision: 3 },
      });

      expect(saved).toMatchObject({ id: opened.id, isDraftRetired: true, revision: 2 });

      const { drafts, recents } = await repo.loadSnapshot();

      expect(drafts).toEqual([]);
      expect(recents).toEqual([
        expect.objectContaining({ byteCount: 6, id: opened.id, lastUsedAt: 5000, revision: 2 }),
      ]);
    });

    it('a newer dirty revision keeps its draft when an older one is saved', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ revision: 8 }) });

      const saved = await repo.saveRecent({
        generation,
        recent: recentInput(),
        retireDraft: { id: 'draft-a', upToRevision: 7 },
      });

      expect(saved.isDraftRetired).toBe(false);
      expect((await repo.loadSnapshot()).drafts).toHaveLength(1);
    });

    it('a failed promotion keeps the draft', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta() });
      backend.failNextWrite(new Error('aborted'));
      await expect(
        repo.saveRecent({ generation, recent: recentInput(), retireDraft: { id: 'draft-a', upToRevision: 1 } }),
      ).rejects.toThrow('aborted');

      expect((await repo.loadSnapshot()).drafts).toHaveLength(1);
    });

    it('Save As under a new name forks a row; the old row keeps its content', async () => {
      const generation = await keep();
      const opened = await repo.saveRecent({ generation, recent: recentInput({ byteCount: 4 }) });
      const forked = await repo.saveRecent({
        generation,
        recent: recentInput({ baseRevision: 1, byteCount: 9, fork: true, id: opened.id, name: 'Tags v2' }),
      });

      expect(forked.id).not.toBe(opened.id);

      const { recents } = await repo.loadSnapshot();

      expect(recents.find(({ id }) => id === opened.id)).toMatchObject({ byteCount: 4, name: 'Tags', revision: 1 });
      expect(recents.find(({ id }) => id === forked.id)).toMatchObject({ byteCount: 9, name: 'Tags v2' });
    });

    it('forks when another tab saved the same recent since this document took it', async () => {
      const generation = await keep();
      const opened = await repo.saveRecent({ generation, recent: recentInput() });

      // tab 1 saves (revision 2); tab 2 still holds base revision 1
      await repo.saveRecent({ generation, recent: recentInput({ baseRevision: 1, id: opened.id }) });

      const fromTab2 = await repo.saveRecent({ generation, recent: recentInput({ baseRevision: 1, id: opened.id }) });

      expect(fromTab2.id).not.toBe(opened.id);
      expect((await repo.loadSnapshot()).recents).toHaveLength(2);
    });

    it('keeps at most ten recents, dropping the least recently used', async () => {
      const generation = await keep();

      for (let i = 0; i < MAX_RECENTS + 1; i += 1) {
        time = 1000 + i;
        await repo.saveRecent({ generation, recent: recentInput({ name: `File ${i}` }) });
      }

      const { recents } = await repo.loadSnapshot();

      expect(recents).toHaveLength(MAX_RECENTS);
      expect(recents.map(({ name }) => name)).not.toContain('File 0');
      expect(recents[0].name).toBe('File 10');
    });

    it('counts previews in the combined budget', () => {
      const recents = [
        { byteCount: 60 * MiB, id: 'r1', lastUsedAt: 1, thumbnailBytes: 0 },
        { byteCount: 30 * MiB, id: 'r2', lastUsedAt: 2, thumbnailBytes: 5 * MiB },
      ] as RecentMeta[];

      expect(planEviction({ drafts: [], incoming: 5 * MiB, recents })).toEqual([]);
      expect(planEviction({ drafts: [], incoming: 6 * MiB, recents })).toEqual(['r1']);
    });

    it('removing a recent leaves a draft made from it', async () => {
      const generation = await keep();
      const opened = await repo.saveRecent({ generation, recent: recentInput() });

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta({ parentRecentId: opened.id }) });
      await repo.removeRecent(opened.id);

      const { drafts, recents } = await repo.loadSnapshot();

      expect(recents).toEqual([]);
      expect(drafts).toHaveLength(1);
    });

    it('reads the preview apart from the list and updates the last use on open', async () => {
      const generation = await keep();
      const { id } = await repo.saveRecent({
        generation,
        recent: recentInput({ thumbnail: 'data:image/png;base64,AA' }),
      });

      await expect(repo.readThumbnail(id)).resolves.toBe('data:image/png;base64,AA');
      time = 9000;
      await repo.touchRecent(id);
      expect((await repo.loadSnapshot()).recents[0].lastUsedAt).toBe(9000);
    });

    it('a missing record is reported as missing', async () => {
      await expectCode(repo.readCopy('recent', 'gone'), 'missing');
    });
  });

  describe('erasure', () => {
    it('Turn off and clear removes every draft and recent and turns writes off', async () => {
      const generation = await keep();

      await repo.saveRecent({ generation, recent: recentInput() });
      await repo.saveRecent({ generation, recent: recentInput() });
      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta() });

      const settings = await repo.turnOffAndClear();

      expect(settings).toMatchObject({ clearGeneration: generation + 1, retention: 'skip' });

      const tables = backend.tables();

      expect(tables[STORE_NAMES.drafts].size + tables[STORE_NAMES.recents].size).toBe(0);
      expect(tables[STORE_NAMES.payloads].size).toBe(0);
      await expectCode(
        repo.putDraft({ blob: new Blob(['Beam']), generation: settings.clearGeneration, meta: draftMeta() }),
        'off',
      );
    });

    it('an app reset erases the copies and the choice itself', async () => {
      const generation = await keep();

      await repo.putDraft({ blob: new Blob(['Beam']), generation, meta: draftMeta() });

      const settings = await repo.resetAll();

      expect(settings).toEqual({ clearGeneration: generation + 1, retention: null, schemaVersion: 1 });
      expect((await repo.loadSnapshot()).drafts).toEqual([]);
    });
  });
});
