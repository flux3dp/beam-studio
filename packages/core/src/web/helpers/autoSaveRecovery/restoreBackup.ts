import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export/utils/common';
import i18n from '@core/helpers/i18n';
import fs from '@core/implementations/fileSystem';

import { adoptBackup, discardBackup } from './pendingBackups';
import type { PendingBackup } from './types';

// readBeam closes this id itself once the scene is in
const LOADING_ID = 'loading_image';
const BEAM_SIGNATURE = [66, 101, 97, 109]; // 'Beam'

/**
 * A backup whose write was cut short (the same power cut that lost the work) would replace the
 * canvas with half a scene. Every .beam starts with the signature and ends with a 0 byte, so a file
 * without either is turned down before anything is touched.
 */
const isCompleteBeam = (content: Uint8Array): boolean =>
  content.length > BEAM_SIGNATURE.length + 1 &&
  BEAM_SIGNATURE.every((byte, index) => content[index] === byte) &&
  content[content.length - 1] === 0;

/** The folder a backup was written to (where the earlier backups of the same document are) */
const getFolder = (filePath: string): string =>
  filePath.slice(0, Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\')));

const openBackupFolder = async (backup: PendingBackup): Promise<void> => {
  let isOpened = false;

  try {
    isOpened = await fs.openFolder(getFolder(backup.path));
  } catch (error) {
    console.error('Auto save recovery: could not open the auto-save folder', error);
  }

  if (!isOpened) alertCaller.popUpError({ message: i18n.lang.autosave.cannot_open_folder });
};

/** What happened, and where an earlier backup of the same document may still be */
const showRestoreFailed = (backup: PendingBackup, name: string): void => {
  const { alert: tAlert, autosave: t } = i18n.lang;

  alertCaller.popUp({
    buttons: [
      { isLeft: true, label: t.open_current_folder, onClick: () => void openBackupFolder(backup) },
      { autoFocus: true, className: 'primary', isDismiss: true, label: tAlert.close, onClick: () => {} },
    ],
    id: 'auto-save-restore-failed',
    message: sprintf(t.restore_failed, name),
    type: AlertConstants.SHOW_POPUP_ERROR,
  });
};

// the restore in progress: a second activation (Enter pressed twice) joins it instead of loading
// the backup again on top of it
let restoreInFlight: null | Promise<boolean> = null;

/**
 * Restore in the recovery notice: load the backup into this editor as an unsaved local document
 * that carries the original document's name. It is never opened as the backup file itself — no path
 * is bound, so the title is not the backup's file name and the first Save asks where to save
 * instead of writing into the auto-save folder. If the editor holds unsaved changes, the ordinary
 * unsaved-changes question comes first.
 *
 * On success the entry moves to this tab (see `adoptBackup`). A file that cannot be loaded leaves
 * the canvas as it was and keeps its entry, so the user can look into it or discard it; a file that
 * has gone meanwhile takes its entry with it. Either way the user is told.
 */
export const restoreBackup = (backup: PendingBackup): Promise<boolean> => {
  if (restoreInFlight) return restoreInFlight;

  const restoring = restoreInEditor(backup).finally(() => {
    restoreInFlight = null;
  });

  restoreInFlight = restoring;

  return restoring;
};

const restoreInEditor = async (backup: PendingBackup): Promise<boolean> => {
  const { lang } = i18n;
  const displayName = backup.name || lang.topbar.untitled;

  if (!(await toggleUnsavedChangedDialog())) return false;

  const revision = currentFileManager.getRevision();

  await Progress.openNonstopProgress({ caption: lang.beambox.popup.loading_image, id: LOADING_ID });

  let isMissing = false;
  let isLoaded = false;

  try {
    // An earlier open can finish while the progress dialog mounts. readBeam guards the read itself.
    if (currentFileManager.getRevision() !== revision) return false;

    isMissing = !fs.exists(backup.path);

    const content = isMissing ? null : fs.readFile(backup.path);

    if (content && typeof content !== 'string' && isCompleteBeam(content)) {
      // a copy on a plain ArrayBuffer, which is what a File part has to be
      isLoaded = await beamFileHelper.readBeam(new File([new Uint8Array(content)], `${displayName}.beam`));
    }
  } catch (error) {
    console.error('Auto save recovery: could not load the backup', error);
  } finally {
    Progress.popById(LOADING_ID);
  }

  if (!isLoaded) {
    // removed since the notice listed it (by hand, or by the rotation): there is nothing to retry
    if (isMissing) discardBackup(backup);

    showRestoreFailed(backup, displayName);

    return false;
  }

  // a new local document: no path, no cloud file. This also ends the previous document's unsaved
  // state, which drops the entry this tab had for it.
  currentFileManager.clear();

  if (backup.name) currentFileManager.setFileName(backup.name);

  currentFileManager.setHasUnsavedChanges(true);
  retireFreshDocument();
  adoptBackup(backup);

  return true;
};

export default restoreBackup;
