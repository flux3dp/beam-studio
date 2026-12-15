import { sprintf } from 'sprintf-js';

import Alert from '@core/app/actions/alert-caller';
import { MiscEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { markDiscardIntent } from '@core/helpers/browserCopies/signals';
import { isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import communicator from '@core/implementations/communicator';

import { saveFile } from '../handlers/save';

export const getDefaultFileName = () => (currentFileManager.getName() || i18n.lang.topbar.untitled).replace('/', ':');

/**
 * Run `fn` with every `use` pointing at its original vector symbol, then switch back.
 *
 * Awaits `fn`: a synchronous wrapper would switch back the moment an async `fn` hit its first
 * await, leaving the rest of it to run against image symbols and their blob urls.
 */
export const switchSymbolWrapper = async <T>(fn: () => Promise<T> | T): Promise<T> => {
  symbolMaker.switchImageSymbolForAll(false);

  try {
    return await fn();
  } finally {
    symbolMaker.switchImageSymbolForAll(true);
  }
};

export const toggleUnsavedChangedDialog = async (): Promise<boolean> => {
  communicator.send(MiscEvents.SaveDialogPopped);

  // the symbol being edited is asked about on its own, before the document (docs/prd/symbol.md S5)
  if (isSymbolEditing()) {
    const { confirmLeaveSymbolEdit } = await import('@core/app/svgedit/symbolDef/editMode/leave');

    if (!(await confirmLeaveSymbolEdit())) return false;
  }

  return new Promise((resolve) => {
    if (!currentFileManager.getHasUnsavedChanges() || !isAtPage('editor')) {
      resolve(true);
    } else {
      const { lang } = i18n;

      Alert.popById('unsaved_change_dialog');
      Alert.popUp({
        buttons: [
          {
            isLeft: true,
            label: lang.alert.dont_save,
            onClick: () => {
              // a replacement that completes now retires the web draft of the work left unsaved
              markDiscardIntent();
              resolve(true);
            },
          },
          // A cancelled or failed save answers false, so the caller stays where it is
          {
            autoFocus: true,
            className: 'primary',
            label: lang.alert.save,
            onClick: async () => {
              try {
                resolve(await saveFile());
              } catch (error) {
                // A rejected write must settle the pending close or replacement too.
                resolve(false);
                console.error('Failed to save the current project', error);
                Alert.popUpError({ message: lang.my_assets.save_failed });
              }
            },
          },
          { isDismiss: true, label: lang.alert.cancel, onClick: () => resolve(false) },
        ],
        caption: sprintf(lang.beambox.popup.save_changes_title, currentFileManager.getName() || lang.topbar.untitled),
        footerLayout: 'stack-below-600',
        id: 'unsaved_change_dialog',
        message: lang.beambox.popup.save_unsave_changed,
        // Esc is Cancel: the caller is waiting for an answer
        onClose: () => resolve(false),
      });
    }
  });
};
