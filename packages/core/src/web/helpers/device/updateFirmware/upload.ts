import progressCaller from '@core/app/actions/progress-caller';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import type { FirmwareType, IDeviceInfo } from '@core/interfaces/IDevice';

import { handleUpdateFinish } from './handleUpdateFinish';

export const uploadToDevice = async (device: IDeviceInfo, file: File, type: FirmwareType = 'firmware') => {
  const res = await deviceMaster.select(device);
  const { lang } = i18n;

  if (res.success) {
    // The dialog has no Cancel (nothing here can stop the upload), so it says what not to do
    // instead. The message is rendered as HTML.
    const withWarning = (progress: string): string => `${progress}<br/>${lang.update.firmware.do_not_power_off}`;

    progressCaller.openSteppingProgress({
      caption: lang.topbar.menu.update_firmware,
      id: 'update-firmware',
      message: withWarning(lang.update.updating),
    });
    try {
      await deviceMaster.updateFirmware(file, type, (r) => {
        const percentage = Number(r.percentage || 0).toFixed(2);

        progressCaller.update('update-firmware', {
          caption: lang.topbar.menu.update_firmware,
          message: withWarning(`${lang.update.updating} (${percentage}%)`),
          percentage,
        });
      });
      handleUpdateFinish(true);
    } catch {
      handleUpdateFinish(false);
    }
    progressCaller.popById('update-firmware');
  }
};
