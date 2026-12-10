import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';
import {
  countEvictable,
  deleteRecords,
  destroyJobHistory,
  evictFinished,
  getAsset,
  getHostId,
  getPointers,
  getStats,
  JobHistoryUnavailableError,
  listRecords,
  putRecord,
  setJobHistoryBackend,
  updateRecord,
} from './repository';

const blobOf = (text: string) => new Blob([text], { type: 'application/fcode' });

describe('job history repository', () => {
  let backend: ReturnType<typeof createMemoryBackend>;

  beforeEach(() => {
    backend = createMemoryBackend();
    setJobHistoryBackend(backend);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('never pretends to save without a durable store', async () => {
    setJobHistoryBackend(null);
    await expect(listRecords()).rejects.toBeInstanceOf(JobHistoryUnavailableError);
    // a profile reset still goes through
    await expect(destroyJobHistory()).resolves.toBeUndefined();
  });

  test('keeps one four-character host tag per install', async () => {
    const hostId = await getHostId();

    expect(hostId).toMatch(/^[A-Z0-9]{4}$/);
    expect(await getHostId()).toBe(hostId);
  });

  test('lists newest send first, an unconfirmed dispatch at its attempt, ties by ID', async () => {
    await putRecord(makeRecord({ id: 'H-a', sentAt: 2_000 }));
    await putRecord(makeRecord({ attemptedAt: 3_000, id: 'H-b', sentAt: undefined, status: 'disconnected' }));
    await putRecord(makeRecord({ id: 'H-c', sentAt: 2_000 }));

    expect((await listRecords()).map(({ id }) => id)).toEqual(['H-b', 'H-c', 'H-a']);
  });

  test('writes files, record and pointer together; a file is saved once for two runs', async () => {
    const blob = blobOf('job');
    const ref = { digest: 'same', size: blob.size, type: blob.type };

    await putRecord(makeRecord({ blob: ref, id: 'H-1' }), { assets: [{ blob, ref }], pointer: true });
    await putRecord(makeRecord({ blob: ref, id: 'H-2' }), { assets: [{ blob: blobOf('other'), ref }] });

    expect(await getAsset('same')).toBe(blob);
    expect(await getPointers()).toEqual({ FAKESERIAL01: 'H-1' });
  });

  test('a failed write leaves nothing behind (e.g. over quota)', async () => {
    setJobHistoryBackend(
      createMemoryBackend({
        rejectPut: (store) => (store === 'assets' ? new Error('QuotaExceededError') : null),
      }),
    );

    const blob = blobOf('job');

    await expect(
      putRecord(makeRecord({ id: 'H-1' }), {
        assets: [{ blob, ref: { digest: 'd', size: blob.size, type: blob.type } }],
      }),
    ).rejects.toThrow('QuotaExceededError');
    expect(await listRecords()).toEqual([]);
  });

  test('moves the machine pointer only forward when asked to', async () => {
    await putRecord(makeRecord({ attemptedAt: 5_000, id: 'H-new' }), { pointer: true });
    await putRecord(makeRecord({ attemptedAt: 1_000, id: 'H-old' }));

    await updateRecord('H-old', (record) => ({ ...record, status: 'disconnected' }), { pointer: 'if-newer' });
    expect(await getPointers()).toEqual({ FAKESERIAL01: 'H-new' });

    await updateRecord('H-old', (record) => record, { pointer: true });
    expect(await getPointers()).toEqual({ FAKESERIAL01: 'H-old' });
  });

  test('an update that returns null keeps the stored record (a result outranks a stale poll)', async () => {
    await putRecord(makeRecord({ id: 'H-1', status: 'completed' }));

    const result = await updateRecord('H-1', () => null);

    expect(result?.status).toBe('completed');
    expect(await updateRecord('missing', (record) => record)).toBeNull();
  });

  test('deleting a run removes only the files no other run uses', async () => {
    const shared = { digest: 'shared', size: 3, type: '' };
    const own = { digest: 'own', size: 2, type: '' };

    await putRecord(makeRecord({ blob: shared, id: 'H-1', thumbnail: own }), {
      assets: [
        { blob: blobOf('abc'), ref: shared },
        { blob: blobOf('xy'), ref: own },
      ],
      pointer: true,
    });
    await putRecord(makeRecord({ blob: shared, id: 'H-2', parentRunId: 'H-1' }));

    expect(await deleteRecords(['H-1'])).toBe(1);
    expect(await getAsset('shared')).toBeDefined();
    expect(await getAsset('own')).toBeUndefined();
    // the pointer stays, so "Resend last job…" can say the job is no longer in history
    expect(await getPointers()).toEqual({ FAKESERIAL01: 'H-1' });

    await deleteRecords(['H-2']);
    expect(await getAsset('shared')).toBeUndefined();
  });

  describe('retention', () => {
    beforeEach(async () => {
      await putRecord(makeRecord({ id: 'H-1', sentAt: 1 }), { pointer: true });
      await putRecord(makeRecord({ id: 'H-2', sentAt: 2, status: 'disconnected' }));
      await putRecord(makeRecord({ id: 'H-3', sentAt: 3, status: 'aborted' }));
      await putRecord(makeRecord({ id: 'H-run', sentAt: 0, status: 'running' }));
      await putRecord(makeRecord({ id: 'H-staged', sentAt: undefined, staged: true, status: 'sending' }));
    });

    test('evicts the oldest finished runs, unknown outcomes included, never active work', async () => {
      expect(await countEvictable(1)).toBe(2);
      expect(await evictFinished(1)).toEqual(['H-2', 'H-1']);
      expect((await listRecords()).map(({ id }) => id).sort()).toEqual(['H-3', 'H-run', 'H-staged']);
    });

    test('at zero clears every finished run and the machine pointers', async () => {
      await evictFinished(0);

      expect((await listRecords()).map(({ id }) => id).sort()).toEqual(['H-run', 'H-staged']);
      expect(await getPointers()).toEqual({});
    });

    test('counts finished runs and their saved bytes once', async () => {
      expect(await getStats()).toEqual({ bytes: 4 * 5, finishedCount: 3 });
    });
  });

  test('a profile reset removes everything', async () => {
    await putRecord(makeRecord({ id: 'H-1' }), { pointer: true });
    await destroyJobHistory();

    expect(await listRecords()).toEqual([]);
    expect(await getPointers()).toEqual({});
  });
});

describe('memory backend', () => {
  test('serializes writes and discards a throwing transaction', async () => {
    const backend = createMemoryBackend();

    await backend.run('readwrite', async (tx) => tx.put('meta', 'a', 1));
    await expect(
      backend.run('readwrite', async (tx) => {
        await tx.put('meta', 'a', 2);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await backend.run('readonly', (tx) => tx.get('meta', 'a'))).toBe(1);
    await expect(backend.run('readonly', (tx) => tx.put('meta', 'a', 3))).rejects.toThrow('readonly');
  });
});
