import { match } from 'ts-pattern';
import { v4 } from 'uuid';

import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { generateBeamBuffer } from '@core/helpers/file/export/utils/beam';
import isWeb from '@core/helpers/is-web';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { Bytes } from './bytes';
import { computeDigest } from './bytes';
import { IDLE_DELAY_MS, MAX_PAYLOAD_BYTES, MAX_WAIT_MS } from './constants';
import { holdDraftLock, releaseDraftLock, writeSessionHint } from './liveDrafts';
import { announceChange, getRepository, loadBrowserCopies } from './service';
import { getCaptureEpoch, getDocumentGeneration, isCapturePaused, subscribeDocumentSignals } from './signals';
import type { DocumentSignal } from './signals';
import type { BrowserCopiesState } from './store';
import { useBrowserCopiesStore } from './store';
import type { DraftMeta, RecentMeta } from './types';
import { ERROR_CODES, getErrorCode } from './types';

/**
 * Keeps the open document's latest complete revision as a draft in this browser (web only,
 * retention on, local documents only).
 *
 * Every committed change counts one revision. A checkpoint is tried 2 s after the last change and
 * at least every 30 s while changes keep coming, and early when the page is hidden; never from
 * beforeunload. One serialization at a time, with at most the latest revision waiting behind it.
 * Each document of each page load writes under its own draft id, so two tabs (or a duplicated tab)
 * never overwrite each other. Async work carries the document generation and the capture epoch and
 * drops its result when either moved on: a checkpoint never describes half of two documents.
 */
interface DocumentWriter {
  /** Last revision kept in the store */
  committedRevision: number;
  dirty: boolean;
  /** Set once the first checkpoint is kept */
  draftId: null | string;
  /**
   * A revision whose checkpoint could not be kept (too big, no room, serialization error): it is not tried
   * again on a timer, only once a newer revision or an explicit flush asks for it
   */
  failedRevision: null | number;
  parentRecentId: null | string;
  recentBaseRevision: null | number;
  /** The recent this document came from or was last saved to */
  recentId: null | string;
  revision: number;
  /** Restored from a draft: that source goes once this writer's first checkpoint commits */
  transfer: null | { id: string; revision: number };
}

/** A local file opened (or saved) before the user chose: kept only if they opt in for this document */
export interface RecentCandidate {
  accept: () => Promise<void>;
  generation: number;
}

const createDocumentWriter = (): DocumentWriter => ({
  committedRevision: 0,
  dirty: false,
  draftId: null,
  failedRevision: null,
  parentRecentId: null,
  recentBaseRevision: null,
  recentId: null,
  revision: 0,
  transfer: null,
});

let svgCanvas: ISVGCanvas | undefined;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

let writer = createDocumentWriter();
let idleTimer: null | ReturnType<typeof setTimeout> = null;
let maxWaitTimer: null | ReturnType<typeof setTimeout> = null;
let inFlight: null | Promise<void> = null;
let isRerunWanted = false;
let candidate: null | RecentCandidate = null;
let teardown: Array<() => void> = [];

const setStore = (state: Partial<BrowserCopiesState>): void => useBrowserCopiesStore.setState(state);

const isRetentionOn = (): boolean => {
  const { retention, status } = useBrowserCopiesStore.getState();

  return status === 'ready' && retention === 'keep';
};

const isEligible = (): boolean => isRetentionOn() && !currentFileManager.isCloudFile && !isCapturePaused();

const cancelTimers = (): void => {
  if (idleTimer) clearTimeout(idleTimer);

  if (maxWaitTimer) clearTimeout(maxWaitTimer);

  idleTimer = null;
  maxWaitTimer = null;
};

/** A press is held, or the pen has a path under way: its points are not a committed change yet */
const isEditInProgress = (): boolean =>
  Boolean(svgCanvas && (svgCanvas.getStarted() || svgCanvas.pathActions.hasDrawingPath()));

/** A timed checkpoint waits for the edit in progress, which commits a change of its own once it is done */
const flushWhenIdle = (): void => {
  if (isEditInProgress()) {
    if (idleTimer) clearTimeout(idleTimer);

    idleTimer = setTimeout(flushWhenIdle, IDLE_DELAY_MS);

    return;
  }

  void flushDraft();
};

const schedule = (): void => {
  if (idleTimer) clearTimeout(idleTimer);

  idleTimer = setTimeout(flushWhenIdle, IDLE_DELAY_MS);
  maxWaitTimer ??= setTimeout(flushWhenIdle, MAX_WAIT_MS);
};

const hasUnkeptRevision = (): boolean => writer.dirty && writer.revision > writer.committedRevision;

const schedulePendingRevision = (): void => {
  // A failed revision waits for the next change. A missed timer or interrupted capture can retry.
  if (!inFlight && !idleTimer && hasUnkeptRevision() && isEligible() && writer.failedRevision !== writer.revision) {
    schedule();
  }
};

const settledWriteState = (): Partial<BrowserCopiesState> => ({
  writeState: useBrowserCopiesStore.getState().lastKeptAt ? 'kept' : 'idle',
});

const serializeScene = async (): Promise<Bytes> => {
  // never puts the pen or node editing away: an explicit flush (page hidden) can come mid-edit
  const buffer = await generateBeamBuffer({ keepEditing: true, thumbnail: false });

  // a view on the same memory: a project can be tens of MiB
  return new Uint8Array(buffer.buffer as ArrayBuffer, buffer.byteOffset, buffer.byteLength);
};

const writeCheckpoint = async (): Promise<void> => {
  const docWriter = writer;
  const generation = getDocumentGeneration();
  const epoch = getCaptureEpoch();
  const { revision } = docWriter;
  const { clearGeneration } = useBrowserCopiesStore.getState();
  const isStale = () =>
    docWriter !== writer ||
    generation !== getDocumentGeneration() ||
    clearGeneration !== useBrowserCopiesStore.getState().clearGeneration ||
    epoch !== getCaptureEpoch() ||
    !isEligible();
  const repository = await getRepository();

  if (!repository || isStale()) return;

  setStore({ writeState: 'writing' });

  const abandonStaleCapture = (): boolean => {
    if (!isStale()) return false;

    if (docWriter === writer) setStore(settledWriteState());

    return true;
  };
  let bytes: Bytes;
  let digest: string;

  try {
    bytes = await serializeScene();

    if (abandonStaleCapture()) return;

    if (bytes.byteLength > MAX_PAYLOAD_BYTES) {
      docWriter.failedRevision = revision;
      setStore({ writeState: 'oversize' });

      return;
    }

    digest = await computeDigest(bytes);
  } catch (error) {
    // A scene load can interrupt image reads. The saved document still deserves a fresh attempt.
    if (abandonStaleCapture()) return;

    console.error('Browser copies: could not serialize the draft', error);

    docWriter.failedRevision = revision;

    if (docWriter === writer) setStore({ writeState: 'failed' });

    return;
  }

  if (abandonStaleCapture()) return;

  // the id only becomes the writer's once something is kept under it: until then a save must still
  // retire the draft this document was restored from (`transfer`), not an id that was never written
  const draftId = docWriter.draftId ?? v4();
  const meta: DraftMeta = {
    byteCount: bytes.byteLength,
    digest,
    id: draftId,
    name: currentFileManager.getName(),
    parentRecentId: docWriter.parentRecentId,
    parentRecentRevision: docWriter.recentBaseRevision,
    revision,
    updatedAt: Date.now(),
    workarea: useDocumentStore.getState().workarea ?? null,
  };

  try {
    await repository.putDraft({
      blob: new Blob([bytes]),
      generation: clearGeneration,
      meta,
      transfer: docWriter.transfer,
    });
  } catch (error) {
    const code = getErrorCode(error);

    if (!code) console.error('Browser copies: could not keep the draft', error);

    if (docWriter !== writer) return;

    match(code)
      .with(ERROR_CODES.cleared, ERROR_CODES.off, () => {
        // cleared or turned off elsewhere: this draft is gone and writes stay off until the user opts in again
        docWriter.draftId = null;
        docWriter.committedRevision = docWriter.revision;
        releaseDraftLock();
        setStore({ currentDraftId: null, lastKeptAt: null, writeState: 'idle' });
        void loadBrowserCopies();
      })
      .with(ERROR_CODES.discarded, () => {
        // discarded in another tab: never resurrect it; a later change starts a new draft
        docWriter.draftId = null;
        docWriter.committedRevision = docWriter.revision;
        releaseDraftLock();
        setStore({ currentDraftId: null, lastKeptAt: null, writeState: 'idle' });
      })
      .with(ERROR_CODES.oversize, () => {
        docWriter.failedRevision = revision;
        setStore({ writeState: 'oversize' });
      })
      .with(ERROR_CODES.quota, () => {
        docWriter.failedRevision = revision;
        setStore({ writeState: 'quota' });
      })
      .otherwise(() => {
        docWriter.failedRevision = revision;
        setStore({ writeState: 'failed' });
      });

    return;
  }

  docWriter.draftId = draftId;
  docWriter.failedRevision = null;
  docWriter.transfer = null;
  docWriter.committedRevision = Math.max(docWriter.committedRevision, revision);

  if (docWriter === writer) {
    writeSessionHint(meta.id);
    holdDraftLock(meta.id);
    setStore({ currentDraftId: meta.id, lastKeptAt: meta.updatedAt, writeState: 'kept' });
  }

  announceChange();
  void loadBrowserCopies();
};

/** Write the latest revision now if one is waiting (page hidden, before a save promotes it) */
export const flushDraft = async (): Promise<void> => {
  cancelTimers();

  if (inFlight) {
    if (hasUnkeptRevision()) isRerunWanted = true;

    return inFlight;
  }

  if (!hasUnkeptRevision() || !isEligible()) return;

  inFlight = writeCheckpoint().finally(() => {
    inFlight = null;

    if (isRerunWanted) {
      isRerunWanted = false;
      void flushDraft();
    } else {
      schedulePendingRevision();
    }
  });

  return inFlight;
};

/** Resolves once no checkpoint is being written */
export const waitForCheckpoint = async (): Promise<void> => {
  while (inFlight) await inFlight;
};

const onDirtyChange = (dirty: boolean): void => {
  writer.dirty = dirty;

  if (useBrowserCopiesStore.getState().isDocumentDirty !== dirty) setStore({ isDocumentDirty: dirty });

  if (!dirty) {
    cancelTimers();

    return;
  }

  writer.revision += 1;

  const { retention, status } = useBrowserCopiesStore.getState();

  if (retention === 'skip') writer.committedRevision = writer.revision;

  // the first committed change of an undecided user brings the choice into the editor
  if (status === 'ready' && retention === null && !currentFileManager.isCloudFile) setStore({ askRetention: true });

  if (isEligible()) schedule();
};

const onDocumentReplaced = (discarded: boolean): void => {
  const previous = writer;

  cancelTimers();
  isRerunWanted = false;
  writer = createDocumentWriter();
  candidate = null;
  releaseDraftLock();
  setStore({ askRetention: false, currentDraftId: null, isDocumentDirty: false, lastKeptAt: null, writeState: 'idle' });

  // an explicit Don't Save followed by a completed replacement retires that session's draft; read its id
  // once the checkpoint in flight is done, since a first checkpoint only sets it when it is kept
  if (discarded) {
    void (async () => {
      const repository = await getRepository();

      try {
        await waitForCheckpoint();

        const { draftId } = previous;

        if (!draftId) return;

        await repository?.discardDraft(draftId);
        announceChange();
        await loadBrowserCopies();
      } catch (error) {
        console.error('Browser copies: could not retire the discarded draft', error);
      }
    })();
  }
};

const onSignal = (signal: DocumentSignal): void => {
  match(signal)
    .with({ type: 'dirty' }, ({ dirty }) => onDirtyChange(dirty))
    .with({ type: 'replaced' }, ({ discarded }) => onDocumentReplaced(discarded))
    .with({ type: 'resumed' }, schedulePendingRevision)
    .exhaustive();
};

const onStoreChange = (state: BrowserCopiesState, previous: BrowserCopiesState): void => {
  const wasOn = previous.status === 'ready' && previous.retention === 'keep';
  const isOn = state.status === 'ready' && state.retention === 'keep';

  // Startup reads the persisted baseline for the first time. Preserve the writer that an
  // explicit file handoff may already have captured while that read was in flight.
  const generationChanged = state.clearGeneration !== previous.clearGeneration;

  if (generationChanged && previous.status === 'loading' && state.status === 'ready' && state.retention !== 'skip') {
    // Edits made before we knew the generation may predate a clear. Never replay them automatically.
    writer.committedRevision = writer.revision;

    return;
  }

  // A suspended tab can miss Skip altogether and observe Keep again with a newer generation.
  if (generationChanged || (state.retention === 'skip' && previous.retention !== 'skip')) {
    cancelTimers();
    candidate = null;
    isRerunWanted = false;

    // Detach any serializer in progress. Keep the edit counter for a download already under way.
    const { dirty, revision } = writer;

    writer = { ...createDocumentWriter(), committedRevision: revision, dirty, revision };
    releaseDraftLock();
    setStore({ askRetention: false, currentDraftId: null, lastKeptAt: null, writeState: 'idle' });

    return;
  }

  if (isOn === wasOn) return;

  if (!isOn) {
    cancelTimers();

    return;
  }

  // just opted in: keep the work already on the canvas, and the file opened before choosing
  if (hasUnkeptRevision() && isEligible()) schedule();

  if (candidate && candidate.generation === getDocumentGeneration()) {
    const accepted = candidate;

    candidate = null;
    void accepted.accept();
  }
};

const onVisibilityChange = (): void => {
  if (document.visibilityState === 'hidden') void flushDraft();
};

const onPageHide = (): void => {
  void flushDraft();
};

/** Start listening to the editor (web only; idempotent) */
export const initDraftWriter = (): void => {
  if (teardown.length || !isWeb()) return;

  teardown = [
    subscribeDocumentSignals(onSignal),
    useBrowserCopiesStore.subscribe(onStoreChange),
    () => document.removeEventListener('visibilitychange', onVisibilityChange),
    () => window.removeEventListener('pagehide', onPageHide),
  ];
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
};

/** Specs */
export const resetDraftWriterForTesting = (): void => {
  teardown.forEach((fn) => fn());
  teardown = [];
  cancelTimers();
  writer = createDocumentWriter();
  inFlight = null;
  isRerunWanted = false;
  candidate = null;
  releaseDraftLock();
};

/** Retain the originating writer across replacement so a pending save can retire its own checkpoint. */
export const getSaveWriter = (): Readonly<DocumentWriter> => writer;

export const getWriterSnapshot = (): Readonly<DocumentWriter> => ({ ...writer });

/** The revision a save is about to hand off */
export const getWriterRevision = (): number => writer.revision;

/** Restore: the canvas now holds `source`; this document writes under a new id and retires it later */
export const adoptRestoredDraft = (source: DraftMeta): void => {
  writer.transfer = { id: source.id, revision: source.revision };
  writer.parentRecentId = source.parentRecentId;
  writer.recentBaseRevision = source.parentRecentRevision ?? null;
  writer.recentId = writer.recentBaseRevision === null ? null : source.parentRecentId;
};

/** Open copy: the canvas now holds this recent, clean */
export const adoptRecent = (recent: Pick<RecentMeta, 'id' | 'revision'>): void => {
  writer.parentRecentId = recent.id;
  writer.recentId = recent.id;
  writer.recentBaseRevision = recent.revision;
};

/** A save promoted the handed-off revision into `recent` */
export const applySavedRecent = ({
  generation,
  id,
  isDraftRetired,
  revision,
  savedRevision,
}: {
  generation: number;
  id: string;
  isDraftRetired: boolean;
  revision: number;
  savedRevision: number;
}): void => {
  if (generation !== getDocumentGeneration()) return;

  writer.parentRecentId = id;
  writer.recentId = id;
  writer.recentBaseRevision = revision;
  writer.transfer = null;

  if (isDraftRetired) {
    writer.committedRevision = Math.max(writer.committedRevision, savedRevision);

    // nothing newer than the saved revision: the draft is gone and so is its status
    if (writer.revision === savedRevision) setStore({ currentDraftId: null, lastKeptAt: null, writeState: 'idle' });
  }
};

/** The draft (or the restored source) a save or cloud upload of `upToRevision` covers */
export const getDraftToRetire = (
  upToRevision: number,
  source: Readonly<DocumentWriter> = writer,
): null | { id: string; upToRevision: number } => {
  if (source.draftId) return { id: source.draftId, upToRevision };

  if (source.transfer) return { id: source.transfer.id, upToRevision: source.transfer.revision };

  return null;
};

/** After a successful cloud upload the document belongs to My Cloud: no more drafts for it */
export const detachDraftAfterCloudSave = (): void => {
  cancelTimers();
  writer.draftId = null;
  writer.transfer = null;
  writer.committedRevision = writer.revision;
  releaseDraftLock();
  setStore({ currentDraftId: null, lastKeptAt: null, writeState: 'idle' });
};

export const setRecentCandidate = (value: null | RecentCandidate): void => {
  candidate = value;
};
