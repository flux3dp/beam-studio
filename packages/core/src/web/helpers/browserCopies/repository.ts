import type { Backend, Tx } from './backend';
import {
  MAX_PAYLOAD_BYTES,
  MAX_RECENTS,
  MAX_TOTAL_BYTES,
  SCHEMA_VERSION,
  SETTINGS_KEY,
  STORE_NAMES,
} from './constants';
import type { CopyKind, CopyMeta, CopySettings, DraftMeta, PayloadRecord, RecentMeta, Retention } from './types';
import { BrowserCopiesError, ERROR_CODES } from './types';

export const DEFAULT_SETTINGS: CopySettings = { clearGeneration: 0, retention: null, schemaVersion: SCHEMA_VERSION };

export interface Snapshot {
  drafts: DraftMeta[];
  recents: RecentMeta[];
  settings: CopySettings;
}

export const payloadKey = (kind: CopyKind, id: string): string => `${kind}:${id}`;

const recentBytes = (recent: RecentMeta): number => recent.byteCount + recent.thumbnailBytes;

export const getUsage = (drafts: DraftMeta[], recents: RecentMeta[]): number =>
  drafts.reduce((sum, draft) => sum + draft.byteCount, 0) +
  recents.reduce((sum, recent) => sum + recentBytes(recent), 0);

/** Newest first: drafts by their last checkpoint, recents by their last use */
export const sortDrafts = (drafts: DraftMeta[]): DraftMeta[] => [...drafts].sort((a, b) => b.updatedAt - a.updatedAt);
export const sortRecents = (recents: RecentMeta[]): RecentMeta[] =>
  [...recents].sort((a, b) => b.lastUsedAt - a.lastUsedAt);

/**
 * Which recents to evict, least recently used first, so that `incoming` more bytes fit and at most
 * `maxRecents` recents remain. Drafts are never evicted for space. Null when even that is not enough.
 */
export const planEviction = ({
  drafts,
  incoming,
  maxRecents = Number.POSITIVE_INFINITY,
  recents,
}: {
  drafts: DraftMeta[];
  incoming: number;
  maxRecents?: number;
  recents: RecentMeta[];
}): null | string[] => {
  const candidates = [...recents].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  const evicted: string[] = [];
  let usage = getUsage(drafts, recents) + incoming;
  let count = recents.length;

  while (count > maxRecents || usage > MAX_TOTAL_BYTES) {
    const next = candidates.shift();

    if (!next) return null;

    evicted.push(next.id);
    usage -= recentBytes(next);
    count -= 1;
  }

  return evicted;
};

const readSettings = async (tx: Tx): Promise<CopySettings> =>
  (await tx.store(STORE_NAMES.settings).get<CopySettings>(SETTINGS_KEY)) ?? DEFAULT_SETTINGS;

/** Every write starts here: the copies must still be on, and not cleared since `generation` was read */
const assertWritable = async (tx: Tx, generation: number): Promise<CopySettings> => {
  const settings = await readSettings(tx);

  if (settings.clearGeneration !== generation) throw new BrowserCopiesError(ERROR_CODES.cleared);

  if (settings.retention !== 'keep') throw new BrowserCopiesError(ERROR_CODES.off);

  return settings;
};

const deleteCopy = async (tx: Tx, kind: CopyKind, id: string): Promise<void> => {
  await tx.store(kind === 'draft' ? STORE_NAMES.drafts : STORE_NAMES.recents).delete(id);
  await tx.store(STORE_NAMES.payloads).delete(payloadKey(kind, id));
};

const clearCopies = async (tx: Tx): Promise<void> => {
  await tx.store(STORE_NAMES.drafts).clear();
  await tx.store(STORE_NAMES.recents).clear();
  await tx.store(STORE_NAMES.payloads).clear();
  await tx.store(STORE_NAMES.tombstones).clear();
};

const assertPayloadSize = (byteCount: number): void => {
  if (byteCount > MAX_PAYLOAD_BYTES) throw new BrowserCopiesError(ERROR_CODES.oversize);
};

export interface PutDraftInput {
  blob: Blob;
  /** The clear generation this tab read */
  generation: number;
  meta: DraftMeta;
  /**
   * Restore forked this writer from another draft: once this first checkpoint commits, the source
   * goes too, unless another writer has moved it on since it was read.
   */
  transfer?: null | { id: string; revision: number };
}

export interface SaveRecentInput {
  generation: number;
  recent: {
    /** The recent's revision when this document took it, to notice another tab's save */
    baseRevision?: null | number;
    blob: Blob;
    byteCount: number;
    digest: string;
    /** Save As under a new name: a new row, the old one keeps its content */
    fork?: boolean;
    /** The recent this document came from or last saved to */
    id?: null | string;
    name: string;
    thumbnail: null | string;
    workarea: null | string;
  };
  /** The draft the handed-off revision covers; a newer checkpoint survives */
  retireDraft?: null | { id: string; upToRevision: number };
}

export interface SaveRecentResult {
  evicted: string[];
  id: string;
  isDraftRetired: boolean;
  revision: number;
}

export const createRepository = (
  backend: Backend,
  { newId, now = () => Date.now() }: { newId: () => string; now?: () => number },
) => {
  const loadSnapshot = (): Promise<Snapshot> =>
    backend.run('readonly', async (tx) => ({
      drafts: sortDrafts(await tx.store(STORE_NAMES.drafts).getAll<DraftMeta>()),
      recents: sortRecents(await tx.store(STORE_NAMES.recents).getAll<RecentMeta>()),
      settings: await readSettings(tx),
    }));

  /** Keep: start keeping copies. Skip: remember only the preference (and erase anything kept). */
  const chooseRetention = (retention: Retention): Promise<CopySettings> =>
    backend.run('readwrite', async (tx) => {
      const current = await readSettings(tx);

      if (retention === 'skip') {
        const settings = { ...current, clearGeneration: current.clearGeneration + 1, retention };

        await clearCopies(tx);
        await tx.store(STORE_NAMES.settings).put(settings, SETTINGS_KEY);

        return settings;
      }

      const settings = { ...current, retention };

      await tx.store(STORE_NAMES.settings).put(settings, SETTINGS_KEY);

      return settings;
    });

  const turnOffAndClear = (): Promise<CopySettings> => chooseRetention('skip');

  /** App reset: the copies and the choice itself go; the generation still moves on for other tabs */
  const resetAll = (): Promise<CopySettings> =>
    backend.run('readwrite', async (tx) => {
      const current = await readSettings(tx);
      const settings = { ...DEFAULT_SETTINGS, clearGeneration: current.clearGeneration + 1 };

      await clearCopies(tx);
      await tx.store(STORE_NAMES.settings).put(settings, SETTINGS_KEY);

      return settings;
    });

  const putDraft = async ({ blob, generation, meta, transfer }: PutDraftInput): Promise<{ evicted: string[] }> => {
    assertPayloadSize(meta.byteCount);

    return backend.run('readwrite', async (tx) => {
      await assertWritable(tx, generation);

      if (await tx.store(STORE_NAMES.tombstones).get(meta.id)) throw new BrowserCopiesError(ERROR_CODES.discarded);

      const drafts = await tx.store(STORE_NAMES.drafts).getAll<DraftMeta>();
      const recents = await tx.store(STORE_NAMES.recents).getAll<RecentMeta>();
      const source = transfer && transfer.id !== meta.id ? drafts.find(({ id }) => id === transfer.id) : undefined;
      // never delete another writer's newer work
      const isSourceRetired = Boolean(source && source.revision === transfer!.revision);
      const otherDrafts = drafts.filter(({ id }) => id !== meta.id && !(isSourceRetired && id === source!.id));
      const evicted = planEviction({ drafts: otherDrafts, incoming: meta.byteCount, recents });

      if (!evicted) throw new BrowserCopiesError(ERROR_CODES.quota);

      for (const id of evicted) await deleteCopy(tx, 'recent', id);

      await tx.store(STORE_NAMES.drafts).put(meta);
      await tx.store(STORE_NAMES.payloads).put<PayloadRecord>({ blob, thumbnail: null }, payloadKey('draft', meta.id));

      if (isSourceRetired) await deleteCopy(tx, 'draft', source!.id);

      return { evicted };
    });
  };

  const saveRecent = async ({ generation, recent, retireDraft }: SaveRecentInput): Promise<SaveRecentResult> => {
    assertPayloadSize(recent.byteCount);

    return backend.run('readwrite', async (tx) => {
      await assertWritable(tx, generation);

      const existing = recent.id ? await tx.store(STORE_NAMES.recents).get<RecentMeta>(recent.id) : undefined;
      // a second tab saved this recent since this document took it: keep both versions reopenable
      const isMovedOn =
        existing !== undefined &&
        recent.baseRevision !== undefined &&
        recent.baseRevision !== null &&
        existing.revision !== recent.baseRevision;
      const isFork = !existing || recent.fork || isMovedOn;
      const id = isFork ? newId() : existing!.id;
      const time = now();
      const thumbnailBytes = recent.thumbnail?.length ?? 0;
      const meta: RecentMeta = {
        byteCount: recent.byteCount,
        digest: recent.digest,
        id,
        lastUsedAt: time,
        name: recent.name,
        revision: isFork ? 1 : existing!.revision + 1,
        savedAt: time,
        thumbnailBytes,
        workarea: recent.workarea,
      };
      const drafts = await tx.store(STORE_NAMES.drafts).getAll<DraftMeta>();
      const draft = retireDraft ? drafts.find(({ id: draftId }) => draftId === retireDraft.id) : undefined;
      const isDraftRetired = Boolean(draft && draft.revision <= retireDraft!.upToRevision);
      const keptDrafts = isDraftRetired ? drafts.filter(({ id: draftId }) => draftId !== draft!.id) : drafts;
      const otherRecents = (await tx.store(STORE_NAMES.recents).getAll<RecentMeta>()).filter(
        ({ id: recentId }) => recentId !== id,
      );
      const evicted = planEviction({
        drafts: keptDrafts,
        incoming: meta.byteCount + thumbnailBytes,
        maxRecents: MAX_RECENTS - 1,
        recents: otherRecents,
      });

      if (!evicted) throw new BrowserCopiesError(ERROR_CODES.quota);

      for (const evictedId of evicted) await deleteCopy(tx, 'recent', evictedId);

      await tx.store(STORE_NAMES.recents).put(meta);
      await tx
        .store(STORE_NAMES.payloads)
        .put<PayloadRecord>({ blob: recent.blob, thumbnail: recent.thumbnail }, payloadKey('recent', id));

      if (isDraftRetired) await deleteCopy(tx, 'draft', draft!.id);

      return { evicted, id, isDraftRetired, revision: meta.revision };
    });
  };

  /** A user discard: the draft goes, and a tombstone stops a suspended writer from bringing it back */
  const discardDraft = (id: string): Promise<void> =>
    backend.run('readwrite', async (tx) => {
      await deleteCopy(tx, 'draft', id);
      await tx.store(STORE_NAMES.tombstones).put({ at: now() }, id);
    });

  /** The draft's work is safe elsewhere (cloud save): it goes, its writer may write again later */
  const retireDraft = (id: string, upToRevision: number): Promise<boolean> =>
    backend.run('readwrite', async (tx) => {
      const draft = await tx.store(STORE_NAMES.drafts).get<DraftMeta>(id);

      if (!draft || draft.revision > upToRevision) return false;

      await deleteCopy(tx, 'draft', id);

      return true;
    });

  /** Removing a recent leaves any draft made from it alone */
  const removeRecent = (id: string): Promise<void> => backend.run('readwrite', (tx) => deleteCopy(tx, 'recent', id));

  const readCopy = <K extends CopyKind>(kind: K, id: string): Promise<{ blob: Blob; meta: CopyMeta<K> }> =>
    backend.run('readonly', async (tx) => {
      const meta = await tx.store(kind === 'draft' ? STORE_NAMES.drafts : STORE_NAMES.recents).get<CopyMeta<K>>(id);
      const payload = await tx.store(STORE_NAMES.payloads).get<PayloadRecord>(payloadKey(kind, id));

      if (!meta || !payload?.blob) throw new BrowserCopiesError(ERROR_CODES.missing);

      return { blob: payload.blob, meta };
    });

  const readThumbnail = (id: string): Promise<null | string> =>
    backend.run(
      'readonly',
      async (tx) =>
        (await tx.store(STORE_NAMES.payloads).get<PayloadRecord>(payloadKey('recent', id)))?.thumbnail ?? null,
    );

  const touchRecent = (id: string): Promise<void> =>
    backend.run('readwrite', async (tx) => {
      const recent = await tx.store(STORE_NAMES.recents).get<RecentMeta>(id);

      if (recent) await tx.store(STORE_NAMES.recents).put({ ...recent, lastUsedAt: now() });
    });

  return {
    chooseRetention,
    discardDraft,
    loadSnapshot,
    putDraft,
    readCopy,
    readThumbnail,
    removeRecent,
    resetAll,
    retireDraft,
    saveRecent,
    touchRecent,
    turnOffAndClear,
  };
};

export type Repository = ReturnType<typeof createRepository>;
