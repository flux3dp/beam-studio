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
  getWriterSnapshot,
  setCandidateHandler,
  setRecentCandidate,
  waitForCheckpoint,
} from './draftWriter';
import type { RecentCandidate } from './draftWriter';
import { announceChange, ensureBrowserCopiesLoaded, getRepository, loadBrowserCopies } from './service';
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

const keepRecent = async ({
  blob,
  fork = false,
  generation,
  name,
  retireUpTo,
}: {
  blob: Blob;
  fork?: boolean;
  generation: number;
  name: string;
  /** A save: the revision it handed off, whose draft it retires */
  retireUpTo?: number;
}): Promise<void> => {
  const repository = await getRepository();

  if (!repository) return;

  const bytes = await readBlobBytes(blob);

  if (!isBeamBytes(bytes) || bytes.byteLength > MAX_PAYLOAD_BYTES) return;

  const [digest, thumbnail] = await Promise.all([computeDigest(bytes), readThumbnail(blob)]);

  if (generation !== getDocumentGeneration()) return;

  // a checkpoint still being written would land after the promotion and bring the draft back
  if (retireUpTo !== undefined) {
    await waitForCheckpoint();

    // the wait can outlast this document (a save then Open): the writer read below would be the next one's
    if (generation !== getDocumentGeneration()) return;
  }

  const writer = getWriterSnapshot();
  const result = await repository.saveRecent({
    generation: useBrowserCopiesStore.getState().clearGeneration,
    recent: {
      baseRevision: writer.recentBaseRevision,
      blob,
      byteCount: bytes.byteLength,
      digest,
      fork,
      id: writer.recentId,
      name,
      thumbnail,
      workarea: useDocumentStore.getState().workarea ?? null,
    },
    retireDraft: retireUpTo === undefined ? null : getDraftToRetire(retireUpTo),
  });

  applySavedRecent({ ...result, generation, savedRevision: retireUpTo ?? writer.revision });
  announceChange();
  await loadBrowserCopies();
};

const acceptCandidate = async ({ blob, generation, name }: RecentCandidate): Promise<void> => {
  try {
    await keepRecent({ blob, generation, name });
  } catch (error) {
    console.warn('Browser copies: could not keep the opened file', error);
  }
};

const keepOrRemember = async (input: { blob: Blob; generation: number; name: string }): Promise<void> => {
  await ensureBrowserCopiesLoaded();

  const { retention, status } = useBrowserCopiesStore.getState();

  if (status !== 'ready') return;

  if (retention === null) {
    // nothing is persisted before the user opts in; the choice appears in the editor
    setCandidateHandler(acceptCandidate);
    setRecentCandidate(input);
    useBrowserCopiesStore.setState({ askRetention: true });

    return;
  }

  if (retention === 'keep') await acceptCandidate(input);
};

/**
 * A local .beam / .bvg finished loading into the editor. A .beam is kept as it is; a .bvg is
 * normalized to a complete .beam after the import. Call after the document identity is set.
 */
export const recordLocalOpen = async ({ file, isBvg, name }: { file: Blob; isBvg: boolean; name: string }) => {
  if (!isWeb()) return;

  const generation = getDocumentGeneration();

  try {
    const blob = isBvg ? new Blob([Uint8Array.from(await generateBeamBuffer({ keepEditing: true }))]) : file;

    if (generation !== getDocumentGeneration()) return;

    await keepOrRemember({ blob, generation, name });
  } catch (error) {
    console.warn('Browser copies: could not keep the opened file', error);
  }
};

/**
 * The browser accepted the download of `blob` (revision `revision` of the open document) as
 * `name`.beam. Promotes that exact revision into the document's recent copy and retires the draft it
 * covers in one transaction; a newer dirty revision keeps its draft. `isRenamed`: Save As under a
 * new name forks a new recent and leaves the old one as it was.
 */
export const recordLocalSave = async ({
  blob,
  isRenamed,
  name,
  revision,
}: {
  blob: Blob;
  isRenamed: boolean;
  name: string;
  revision: number;
}): Promise<void> => {
  if (!isWeb()) return;

  const generation = getDocumentGeneration();

  try {
    // a Save right after the page opened may come before the first read finished
    await ensureBrowserCopiesLoaded();

    const { retention, status } = useBrowserCopiesStore.getState();

    if (status !== 'ready' || retention === 'skip') return;

    if (retention === null) {
      await keepOrRemember({ blob, generation, name });

      return;
    }

    await keepRecent({ blob, fork: isRenamed, generation, name, retireUpTo: revision });
  } catch (error) {
    // the draft stays: it still holds the work
    console.warn('Browser copies: could not keep the saved file', error);
  }
};

/**
 * The open (local) document was uploaded to My Cloud: its draft is retired after the server said
 * yes, and later cloud edits are not drafted. Earlier local recents stay manageable.
 */
export const retireAfterCloudSave = async (): Promise<void> => {
  if (!isWeb()) return;

  const generation = getDocumentGeneration();

  try {
    await waitForCheckpoint();

    // another document opened meanwhile: its draft is not the one the upload saved
    if (generation !== getDocumentGeneration()) return;

    const draft = getDraftToRetire(getWriterSnapshot().revision);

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
