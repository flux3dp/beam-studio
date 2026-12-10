import Alert from '@core/app/actions/alert-caller';
import { MiscEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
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

export const toggleUnsavedChangedDialog = async (): Promise<boolean> =>
  new Promise((resolve) => {
    communicator.send(MiscEvents.SaveDialogPopped);

    if (!currentFileManager.getHasUnsavedChanges() || window.location.hash !== '#/studio/beambox') {
      resolve(true);
    } else {
      const { lang } = i18n;

      Alert.popById('unsaved_change_dialog');
      Alert.popUp({
        buttonLabels: [lang.alert.save, lang.alert.dont_save, lang.alert.cancel],
        callbacks: [
          // A cancelled or failed save answers false, so the caller stays where it is
          async () => resolve(await saveFile()),
          () => resolve(true),
          () => resolve(false),
        ],
        id: 'unsaved_change_dialog',
        message: lang.beambox.popup.save_unsave_changed,
        // Esc is Cancel: the caller is waiting for an answer
        onClose: () => resolve(false),
        primaryButtonIndex: 0,
      });
    }
  });
