import alertCaller from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import fileSystem from '@core/implementations/fileSystem';

const openAutoSaveFolder = async (): Promise<void> => {
  try {
    // The native file picker also uses this alert. Keep the editor and its autosave timer out of picker initialization.
    const { default: autoSaveHelper } = await import('@core/helpers/auto-save-helper');

    if (await fileSystem.openFolder(autoSaveHelper.getConfig().directory)) return;
  } catch (error) {
    console.error('Could not open the Auto Save folder', error);
  }

  alertCaller.popUpError({ message: i18n.lang.autosave.cannot_open_folder });
};

/** Only a confirmed zero-byte file is empty. A failed read gives no evidence about its size. */
export const showBeamOpenFailure = (reason: 'empty' | 'unreadable'): void => {
  const { lang } = i18n;
  const message = reason === 'empty' ? lang.support.recover.empty : lang.project_templates.open_failed;
  const warning = { id: 'open_project_failed', type: AlertConstants.SHOW_POPUP_WARNING };

  if (isWeb()) {
    alertCaller.popUp({ ...warning, message });

    return;
  }

  alertCaller.popUp({
    ...warning,
    buttons: [
      { isLeft: true, label: lang.autosave.open_current_folder, onClick: openAutoSaveFolder },
      { autoFocus: true, isDismiss: true, label: lang.alert.close, type: 'primary' },
    ],
    caption: message,
    footerLayout: 'stack-below-600',
    message: lang.support.recover.save_copy,
  });
};
