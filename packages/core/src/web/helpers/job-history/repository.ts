import type { Backend, Tx } from './backend';
import { createIdbBackend } from './backend';
import type { AssetRef, JobHistoryStats, JobRecord } from './types';
import { isFinished } from './types';

let backend: Backend | null | undefined;

/** Specs inject an in-memory backend; `null` stands for a browser without IndexedDB */
export const setJobHistoryBackend = (value: Backend | null | undefined): void => {
  backend = value;
};

export class JobHistoryUnavailableError extends Error {
  constructor() {
    super('Job history storage is unavailable');
    this.name = 'JobHistoryUnavailableError';
  }
}

const getBackend = (): Backend => {
  if (backend === undefined) {
    backend = typeof indexedDB === 'undefined' ? null : createIdbBackend(indexedDB);
  }

  // never pretend: without a durable store nothing claims to be saved
  if (!backend) throw new JobHistoryUnavailableError();

  return backend;
};

/** Ordering of the lists: latest send first; a dispatch never confirmed sorts at its attempt; ties by ID */
export const getSortTime = (record: JobRecord): number => record.sentAt ?? record.attemptedAt;

export const compareNewestFirst = (a: JobRecord, b: JobRecord): number =>
  getSortTime(b) - getSortTime(a) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

/** Pointers are kept per physical machine: its serial, else its UUID; never its name or address */
const pointerKey = ({ machine }: JobRecord): string => machine.serial || machine.uuid;

const HOST_ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** The `[A-Z0-9]{4}` tag of this install, prefixed to every run ID (parent PRD §7.6.3) */
export const getHostId = async (): Promise<string> =>
  getBackend().run('readwrite', async (tx) => {
    const saved = await tx.get<string>('meta', 'hostId');

    if (saved) return saved;

    const hostId = Array.from(
      { length: 4 },
      () => HOST_ID_CHARS[Math.floor(Math.random() * HOST_ID_CHARS.length)],
    ).join('');

    await tx.put('meta', 'hostId', hostId);

    return hostId;
  });

export const listRecords = async (): Promise<JobRecord[]> =>
  (await getBackend().run('readonly', (tx) => tx.getAll<JobRecord>('records'))).sort(compareNewestFirst);

export const getRecord = (id: string): Promise<JobRecord | undefined> =>
  getBackend().run('readonly', (tx) => tx.get<JobRecord>('records', id));

/** Machine serial → ID of the last attempted or accepted dispatch to it */
export const getPointers = async (): Promise<Record<string, string>> =>
  getBackend().run('readonly', async (tx) => {
    const keys = await tx.getAllKeys('pointers');
    const values = await tx.getAll<string>('pointers');

    return Object.fromEntries(keys.map((key, i) => [key, values[i]]));
  });

export const getAsset = (digest: string): Promise<Blob | undefined> =>
  getBackend().run('readonly', (tx) => tx.get<Blob>('assets', digest));

export interface AssetWrite {
  blob: Blob;
  ref: AssetRef;
}

/** Writes the files, the record and (optionally) the machine pointer together */
export const putRecord = async (
  record: JobRecord,
  { assets = [], pointer = false }: { assets?: AssetWrite[]; pointer?: boolean } = {},
): Promise<void> =>
  getBackend().run('readwrite', async (tx) => {
    for (const { blob, ref } of assets) {
      // an identical file is already saved (a resend, a restart of the same job)
      if (!(await tx.get('assets', ref.digest))) await tx.put('assets', ref.digest, blob);
    }

    await tx.put('records', record.id, record);

    if (pointer) await tx.put('pointers', pointerKey(record), record.id);
  });

/**
 * Read-modify-write of one record. `update` returns null to leave it as it is (e.g. a terminal result
 * already recorded outranks a later poll). Resolves with the stored record, or null when it is gone.
 */
export const updateRecord = async (
  id: string,
  update: (record: JobRecord) => JobRecord | null,
  /** `if-newer`: only when the machine's last dispatch is not a later one (recovery of an old attempt) */
  { pointer = false }: { pointer?: 'if-newer' | boolean } = {},
): Promise<JobRecord | null> =>
  getBackend().run('readwrite', async (tx) => {
    const current = await tx.get<JobRecord>('records', id);

    if (!current) return null;

    const next = update(current);

    if (!next) return current;

    await tx.put('records', id, next);

    if (pointer === 'if-newer') {
      const pointedId = await tx.get<string>('pointers', pointerKey(next));
      const pointed = pointedId ? await tx.get<JobRecord>('records', pointedId) : undefined;

      if (!pointed || pointed.attemptedAt <= next.attemptedAt) await tx.put('pointers', pointerKey(next), id);
    } else if (pointer) {
      await tx.put('pointers', pointerKey(next), id);
    }

    return next;
  });

/** Deletes files no remaining record refers to; two runs can share one file */
const reclaimAssets = async (tx: Tx, removed: JobRecord[]): Promise<void> => {
  const candidates = new Set<string>();

  removed.forEach(({ blob, thumbnail }) => {
    if (blob) candidates.add(blob.digest);

    if (thumbnail) candidates.add(thumbnail.digest);
  });

  if (candidates.size === 0) return;

  const remaining = await tx.getAll<JobRecord>('records');

  remaining.forEach(({ blob, thumbnail }) => {
    if (blob) candidates.delete(blob.digest);

    if (thumbnail) candidates.delete(thumbnail.digest);
  });

  for (const digest of candidates) await tx.delete('assets', digest);
};

const deleteInTx = async (tx: Tx, ids: string[]): Promise<JobRecord[]> => {
  const removed: JobRecord[] = [];

  for (const id of ids) {
    const record = await tx.get<JobRecord>('records', id);

    if (record) {
      removed.push(record);
      await tx.delete('records', id);
    }
  }

  await reclaimAssets(tx, removed);

  return removed;
};

/** Removes records and their files; a machine pointer to one of them is left to say "no longer in history" */
export const deleteRecords = async (ids: string[]): Promise<number> =>
  getBackend().run('readwrite', async (tx) => (await deleteInTx(tx, ids)).length);

/** Finished records beyond `limit`, oldest first (immutable ID breaks ties); active work is never included */
const pickEvictable = (records: JobRecord[], limit: number): JobRecord[] =>
  records
    .filter(({ staged, status }) => !staged && isFinished(status))
    .sort(compareNewestFirst)
    .slice(Math.max(0, limit));

export const countEvictable = async (limit: number): Promise<number> =>
  pickEvictable(await listRecords(), limit).length;

/**
 * Trims finished history to `limit` in one transaction. At 0, history is off: the machine pointers go
 * too, so no name or payload of a removed job is kept.
 */
export const evictFinished = async (limit: number): Promise<string[]> =>
  getBackend().run('readwrite', async (tx) => {
    const records = await tx.getAll<JobRecord>('records');
    const evicted = pickEvictable(records, limit).map(({ id }) => id);

    await deleteInTx(tx, evicted);

    if (limit <= 0) await tx.clear('pointers');

    return evicted;
  });

export const getStats = async (): Promise<JobHistoryStats> => {
  const records = await listRecords();
  const sizes = new Map<string, number>();

  records.forEach(({ blob, thumbnail }) => {
    if (blob) sizes.set(blob.digest, blob.size);

    if (thumbnail) sizes.set(thumbnail.digest, thumbnail.size);
  });

  return {
    bytes: [...sizes.values()].reduce((sum, size) => sum + size, 0),
    finishedCount: records.filter(({ staged, status }) => !staged && isFinished(status)).length,
  };
};

/** Profile reset: removes every record, file and pointer */
export const destroyJobHistory = async (): Promise<void> => {
  try {
    await getBackend().destroy();
  } catch (error) {
    if (!(error instanceof JobHistoryUnavailableError)) throw error;
  }
};
