import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { cancelDiscardIntent } from '@core/helpers/browserCopies/signals';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { checkIsAtEditor } from '@core/helpers/hashHelper';

/**
 * Templates and bundled examples download after the unsaved-changes question. Only the
 * revision that was confirmed may be replaced. Keep the model change provisional until
 * the actual reader has accepted this scene.
 */
export const applyProject = async (
  revision: number,
  workarea: undefined | WorkAreaModel,
  read: () => Promise<boolean>,
): Promise<'cancelled' | 'failed' | 'loaded'> => {
  if (!checkIsAtEditor()) return 'cancelled';

  if (currentFileManager.getRevision() !== revision) {
    if (!currentFileManager.getHasUnsavedChanges() || !(await toggleUnsavedChangedDialog())) return 'cancelled';
  }

  const change = workarea && useDocumentStore.getState().workarea !== workarea ? changeWorkarea(workarea) : null;

  try {
    if (await read()) return 'loaded';
  } catch (error) {
    console.error('Failed to open a bundled project', error);
  }

  change?.unapply(undefined);
  cancelDiscardIntent();

  return 'failed';
};
