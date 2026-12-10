import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import alertConstants from '@core/app/constants/alert-constants';
import i18n from '@core/helpers/i18n';

/**
 * #804: the document's work area is not allowed on the selected machine. The start attempt ends
 * either way; Cancel is the focused default and Document Settings opens with the machine field
 * focused. `endsPreview` is for Path Preview, which has to be left before the settings open.
 */
export const showUnavailableWorkareaAlert = ({ endsPreview }: { endsPreview?: () => void } = {}): void => {
  const { lang } = i18n;

  alertCaller.popUp({
    buttons: [
      { autoFocus: true, isDismiss: true, label: lang.alert.cancel, onClick: () => {} },
      {
        label: lang.topbar.menu.document_setting,
        onClick: () => {
          endsPreview?.();
          dialogCaller.showDocumentSettings({ focusWorkarea: true });
        },
        type: 'primary',
      },
    ],
    id: 'workarea unavailable',
    message: endsPreview
      ? `${lang.message.unavailableWorkarea}\n${lang.beambox.path_preview.settings_ends_preview}`
      : lang.message.unavailableWorkarea,
    type: alertConstants.SHOW_POPUP_ERROR,
  });
};
