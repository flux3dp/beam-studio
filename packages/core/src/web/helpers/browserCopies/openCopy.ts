import alertCaller from '@core/app/actions/alert-caller';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export/utils/common';
import i18n from '@core/helpers/i18n';

import type { Bytes } from './bytes';
import { verifyPayload } from './bytes';
import { adoptRecent, adoptRestoredDraft } from './draftWriter';
import { announceChange, discardDraft, getRepository, loadBrowserCopies, removeRecent } from './service';
import { cancelDiscardIntent } from './signals';
import { useBrowserCopiesStore } from './store';
import type { CopyKind, DraftMeta, RecentMeta } from './types';
import { ERROR_CODES, getErrorCode } from './types';

/** What a Welcome action hands to the editor in memory: a record id, never the bytes */
export interface BrowserCopyRequest {
  id: string;
  kind: CopyKind;
  /** The revision the list showed; the editor re-reads the record and opens what is there now */
  revision?: number;
}

const LOADING_ID = 'loading_image';

const showOpenFailed = ({
  canRemove,
  id,
  kind,
  name,
}: {
  canRemove: boolean;
  id: string;
  kind: CopyKind;
  name: string;
}) => {
  const { alert: tAlert, browser_copies: t } = i18n.lang;

  alertCaller.popUp({
    buttons: [
      ...(canRemove
        ? [
            {
              isLeft: true,
              label: kind === 'draft' ? t.discard : t.remove,
              onClick: () => void (kind === 'draft' ? discardDraft(id) : removeRecent(id)),
            },
          ]
        : []),
      { autoFocus: true, className: 'primary', isDismiss: true, label: tAlert.close, onClick: () => {} },
    ],
    caption: t.open_failed,
    id: 'browser-copy-open-failed',
    message: name,
    type: AlertConstants.SHOW_POPUP_ERROR,
  });
};

// the open in progress: a second activation (Enter pressed twice on Restore) joins it instead of
// loading the copy again on top of it
let openInFlight: null | Promise<boolean> = null;

/**
 * Load a draft (Restore) or a recent copy (Open copy) into this editor. A draft opens dirty with its
 * name or Untitled, a recent opens clean; neither binds a disk path or a cloud file, so the first
 * local Save asks for a name as usual. The stored bytes are checked before the canvas changes, and
 * stay where they are whatever happens, so a failure can be retried.
 *
 * @param options.askUnsaved false for a Welcome handoff, where the editor holds nothing yet
 */
export const openBrowserCopy = (
  request: BrowserCopyRequest,
  options: { askUnsaved?: boolean } = {},
): Promise<boolean> => {
  if (openInFlight) return openInFlight;

  const opening = openCopyInEditor(request, options).finally(() => {
    openInFlight = null;
  });

  openInFlight = opening;

  return opening;
};

const openCopyInEditor = async (
  { id, kind }: BrowserCopyRequest,
  { askUnsaved = true }: { askUnsaved?: boolean },
): Promise<boolean> => {
  const lang = i18n.lang;
  const listed = [...useBrowserCopiesStore.getState().drafts, ...useBrowserCopiesStore.getState().recents].find(
    (copy) => copy.id === id,
  );
  const displayName = listed?.name || lang.topbar.untitled;

  if (askUnsaved && !(await toggleUnsavedChangedDialog())) return false;

  const revision = currentFileManager.getRevision();
  const repository = await getRepository();
  let meta: DraftMeta | RecentMeta;
  let bytes: Bytes;

  try {
    if (!repository) throw new Error(ERROR_CODES.unavailable);

    const copy = await repository.readCopy(kind, id);

    meta = copy.meta;
    bytes = await verifyPayload(copy.blob, copy.meta);
  } catch (error) {
    console.error('Browser copies: could not read the copy', error);
    cancelDiscardIntent();
    // removed meanwhile (maybe in another tab): nothing to remove; unreadable: offer to remove it
    showOpenFailed({ canRemove: getErrorCode(error) === ERROR_CODES.corrupt, id, kind, name: displayName });
    void loadBrowserCopies();

    return false;
  }

  const name = meta.name || null;

  await Progress.openNonstopProgress({ caption: lang.beambox.popup.loading_image, id: LOADING_ID });

  let isLoaded = false;

  try {
    // Only the revision confirmed before storage I/O may be replaced. readBeam pauses capture
    // during application so user edits while waiting for bytes can still reach the draft writer.
    if (revision !== currentFileManager.getRevision()) {
      cancelDiscardIntent();

      return false;
    }

    isLoaded = await beamFileHelper.readBeam(new File([bytes], `${name ?? 'untitled'}.beam`));
  } catch (error) {
    console.error('Browser copies: could not load the copy', error);
  } finally {
    Progress.popById(LOADING_ID);
  }

  if (!isLoaded) {
    cancelDiscardIntent();
    showOpenFailed({ canRemove: false, id, kind, name: name ?? lang.topbar.untitled });

    return false;
  }

  // a new local document: no path, no cloud file, no confirmed download name
  currentFileManager.clear();

  if (name) currentFileManager.setFileName(name);

  if (kind === 'draft') {
    adoptRestoredDraft(meta as DraftMeta);
    currentFileManager.setHasUnsavedChanges(true);
  } else {
    adoptRecent(meta as RecentMeta);
    currentFileManager.setHasUnsavedChanges(false);

    try {
      await repository!.touchRecent(id);
      announceChange();
    } catch (error) {
      console.warn('Browser copies: could not update the last use', error);
    }
  }

  retireFreshDocument();
  useBrowserCopiesStore.setState({ suggestionDismissed: true });
  void loadBrowserCopies();

  return true;
};
