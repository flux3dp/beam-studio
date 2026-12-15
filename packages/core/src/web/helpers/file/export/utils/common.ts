import Alert from '@core/app/actions/alert-caller';
import { MiscEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { confirmLeaveSymbolEdit } from '@core/app/svgedit/symbolDef/editMode/leave';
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
  if (!(await confirmLeaveSymbolEdit())) return false;

  return new Promise((resolve) => {
    if (!currentFileManager.getHasUnsavedChanges() || !isAtPage('editor')) {
      resolve(true);
    } else {
      const { lang } = i18n;

      Alert.popById('unsaved_change_dialog');
      Alert.popUp({
        buttonLabels: [lang.alert.save, lang.alert.dont_save, lang.alert.cancel],
        callbacks: [
          async () => {
            if (await saveFile()) resolve(true);
          },
          () => resolve(true),
          () => resolve(false),
        ],
        id: 'unsaved_change_dialog',
        message: lang.beambox.popup.save_unsave_changed,
        primaryButtonIndex: 0,
      });
    }
  });
};
