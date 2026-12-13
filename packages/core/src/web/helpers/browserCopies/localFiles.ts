import { useDocumentStore } from '@core/app/stores/documentStore';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { generateBeamBuffer } from '@core/helpers/file/export/utils/beam';
import isWeb from '@core/helpers/is-web';

import { computeDigest, isBeamBytes, readBlobBytes } from './bytes';
import { MAX_PAYLOAD_BYTES } from './constants';
import {
  applySavedRecent,
  detachDraftAfterCloudSave,
  getDraftToRetire,
  getSaveWriter,
  setRecentCandidate,
  waitForCheckpoint,
} from './draftWriter';
import { announceChange, captureClearGeneration, getRepository, loadBrowserCopies } from './service';
import { getDocumentGeneration } from './signals';
import { useBrowserCopiesStore } from './store';

/**
 * Where local files meet the recent library (web only): a completed local open or a successful
 * download handoff makes a reopenable copy. Every failure here is logged and swallowed — a cache
 * problem never turns a completed open or save into a failed one.
 */

const readThumbnail = async (blob: Blob): Promise<null | string> => {
  try {
    const { thumbnail } = await beamFileHelper.readBeamFileInfo(blob as File);

    return thumbnail || null;
  } catch {
    return null;
  }
};

interface Source {
  clearGeneration: Promise<null | number>;
  generation: number;
  skipped: boolean;
  workarea: null | string;
  writer: ReturnType<typeof getSaveWriter>;
}

/** Capture before serialization, while the work area and writer still belong to these bytes. */
export const captureLocalFile = (): Source => {
  const { retention } = useBrowserCopiesStore.getState();

  return {
    clearGeneration: captureClearGeneration(),
    generation: getDocumentGeneration(),
    skipped: retention === 'skip',
    workarea: useDocumentStore.getState().workarea ?? null,
    writer: getSaveWriter(),
  };
};

interface Destination {
  baseRevision: null | number;
  committed: number;
  id: null | string;
  issued: number;
  pending: Promise<void>;
}

// One destination per writer until Save As. Compressing or reading a thumbnail can finish in any
// order. Serialize only the transactions that advance the same base revision.
const destinations = new WeakMap<Source['writer'], Destination>();

const reserveDestination = ({ writer }: Source, fork: boolean) => {
  let destination = destinations.get(writer);

  if (fork || !destination) {
    destination = {
      baseRevision: fork ? null : writer.recentBaseRevision,
      committed: 0,
      id: fork ? null : writer.recentId,
      issued: 0,
      pending: Promise.resolve(),
    };
    destinations.set(writer, destination);
  }

  destination.issued += 1;

  return { destination, order: destination.issued };
};

interface LocalFile {
  blob: Blob;
  name: string;
  revision?: number;
  source: Source;
  target: ReturnType<typeof reserveDestination>;
}

const keepRecent = async (
  { blob, name, revision, source, target }: LocalFile,
  clearGeneration: number,
): Promise<void> => {
  const { generation, workarea, writer } = source;
  const { destination, order } = target;
  const repository = await getRepository();

  if (!repository) return;

  const bytes = await readBlobBytes(blob);

  if (!isBeamBytes(bytes) || bytes.byteLength > MAX_PAYLOAD_BYTES) return;

  const [digest, thumbnail] = await Promise.all([computeDigest(bytes), readThumbnail(blob)]);

  const commit = async () => {
    if (order <= destination.committed) return;

    if (revision !== undefined) await waitForCheckpoint();

    const state = useBrowserCopiesStore.getState();

    if (state.clearGeneration !== clearGeneration || state.retention !== 'keep') return;

    const result = await repository.saveRecent({
      generation: clearGeneration,
      recent: {
        baseRevision: destination.baseRevision,
        blob,
        byteCount: bytes.byteLength,
        digest,
        id: destination.id,
        name,
        thumbnail,
        workarea,
      },
      retireDraft: revision === undefined ? null : getDraftToRetire(revision, writer),
    });

    destination.id = result.id;
    destination.baseRevision = result.revision;
    destination.committed = order;

    // A completed handoff belongs to its original document even after Open or a renamed Save As.
    if (writer === getSaveWriter() && destinations.get(writer) === destination) {
      applySavedRecent({ ...result, generation, savedRevision: revision ?? writer.revision });
    }

    announceChange();
    await loadBrowserCopies();
  };

  destination.pending = destination.pending.then(commit, commit);

  await destination.pending;
};

const keepOrRemember = async (input: LocalFile): Promise<void> => {
  const { source } = input;

  if (source.skipped) return;

  const captured = await source.clearGeneration;

  const { clearGeneration, retention, status } = useBrowserCopiesStore.getState();

  if (status !== 'ready' || captured !== clearGeneration) return;

  if (retention === null) {
    const { destination, order } = input.target;

    // A slow BVG conversion must not displace the more recent pending Save.
    if (
      source.writer !== getSaveWriter() ||
      destinations.get(source.writer) !== destination ||
      order !== destination.issued
    ) {
      return;
    }

    setRecentCandidate({
      accept: async () => {
        try {
          await keepRecent(input, clearGeneration);
        } catch (error) {
          console.warn('Browser copies: could not keep the chosen file', error);
        }
      },
      generation: source.generation,
    });
    useBrowserCopiesStore.setState({ askRetention: true });

    return;
  }

  if (retention === 'keep') await keepRecent(input, clearGeneration);
};

/** Keep the original .beam, or normalize an imported .bvg while it is still on the canvas. */
export const recordLocalOpen = async ({ file, isBvg, name }: { file: Blob; isBvg: boolean; name: string }) => {
  if (!isWeb()) return;

  const source = captureLocalFile();

  if (source.skipped) return;

  const target = reserveDestination(source, false);

  try {
    const blob = isBvg ? new Blob([Uint8Array.from(await generateBeamBuffer({ keepEditing: true }))]) : file;

    if (source.generation !== getDocumentGeneration()) return;

    await keepOrRemember({ blob, name, source, target });
  } catch (error) {
    console.warn('Browser copies: could not keep the opened file', error);
  }
};

/** A successful browser download handoff promotes only the revision it covers. */
export const recordLocalSave = async ({
  blob,
  isRenamed,
  name,
  revision,
  source = captureLocalFile(),
}: {
  blob: Blob;
  isRenamed: boolean;
  name: string;
  revision: number;
  source?: Source;
}): Promise<void> => {
  if (!isWeb()) return;

  try {
    await keepOrRemember({ blob, name, revision, source, target: reserveDestination(source, isRenamed) });
  } catch (error) {
    console.warn('Browser copies: could not keep the saved file', error);
  }
};

/** A first checkpoint can assign its id while the upload is pending. Pin the writer and revision now. */
export const captureCloudDraft = () => {
  const writer = getSaveWriter();

  return { generation: getDocumentGeneration(), revision: writer.revision, writer };
};

/** Retire the local draft covered by this upload. Earlier local recents stay manageable. */
export const retireAfterCloudSave = async ({
  generation,
  revision,
  writer,
}: ReturnType<typeof captureCloudDraft>): Promise<void> => {
  if (!isWeb()) return;

  try {
    await waitForCheckpoint();

    if (generation !== getDocumentGeneration() || writer !== getSaveWriter() || writer.revision !== revision) return;

    const draft = getDraftToRetire(revision, writer);

    detachDraftAfterCloudSave();

    if (!draft) return;

    const repository = await getRepository();

    await repository?.retireDraft(draft.id, draft.upToRevision);
    announceChange();
    await loadBrowserCopies();
  } catch (error) {
    console.warn('Browser copies: could not retire the draft after the cloud save', error);
  }
};
