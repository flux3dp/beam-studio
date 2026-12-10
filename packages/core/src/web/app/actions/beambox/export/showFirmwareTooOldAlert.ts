import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import i18n from '@core/helpers/i18n';

/** #814: the firmware is below USABLE_VERSION and can only be updated with an SD card. */
export const showFirmwareTooOldAlert = (id?: string): void => {
  const { lang } = i18n;

  alertCaller.popUp({
    buttons: [{ autoFocus: true, isDismiss: true, label: lang.alert.ok, onClick: () => {}, type: 'primary' }],
    id,
    message: `#814 ${lang.update.firmware.firmware_too_old_update_by_sdcard}`,
    type: alertConstants.SHOW_POPUP_ERROR,
  });
};
