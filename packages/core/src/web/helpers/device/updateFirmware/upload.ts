import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import type { FirmwareType, IDeviceInfo } from '@core/interfaces/IDevice';

import { handleUpdateFinish } from './handleUpdateFinish';

/** Hide Progress is offered only after the percentage has not moved for this long (never an upload timeout) */
export const FIRMWARE_STALL_REVEAL_MS = 60000;

const PENDING_WARNING_KEY = 'firmware-update-pending';

/**
 * One firmware, mainboard or headboard upload at a time in this tab, whatever the machine. Taken
 * when an upload starts, released only when it ends (machine not selected, success or failure);
 * never by Hide Progress, 100 % or elapsed time.
 */
let pendingUpload: null | { name: string } = null;

/**
 * True, after telling the user, when another firmware upload of this tab has not ended yet. A
 * refused attempt is dropped, not queued.
 */
export const refuseIfFirmwareUploadPending = (): boolean => {
  if (!pendingUpload) return false;

  MessageCaller.openMessage({
    content: sprintf(i18n.lang.update.firmware.upload_already_pending, pendingUpload.name),
    duration: 8,
    key: 'firmware-upload-already-pending',
    level: MessageLevel.INFO,
  });

  return true;
};

const selectAndUpload = async (device: IDeviceInfo, file: File, type: FirmwareType): Promise<void> => {
  const res = await deviceMaster.select(device);
  const { lang } = i18n;

  if (res.success) {
    // The dialog has no Cancel (nothing here can stop the upload), so it says what not to do
    // instead. The message is rendered as HTML.
    const withWarning = (progress: string): string => `${progress}<br/>${lang.update.firmware.do_not_power_off}`;

    // Once hidden, the power warning stays on screen as a persistent message until the result
    const pendingWarning = `${lang.update.firmware.awaiting_result} ${lang.update.firmware.do_not_power_off}`;

    progressCaller.openSteppingProgress({
      caption: lang.topbar.menu.update_firmware,
      hideHint: pendingWarning,
      id: 'update-firmware',
      message: withWarning(lang.update.updating),
      onHide: () =>
        MessageCaller.openMessage({
          content: pendingWarning,
          duration: 0,
          key: PENDING_WARNING_KEY,
          level: MessageLevel.WARNING,
        }),
      revealOnEsc: false,
      stallRevealMs: FIRMWARE_STALL_REVEAL_MS,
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
      MessageCaller.closeMessage(PENDING_WARNING_KEY);
      handleUpdateFinish(true);
    } catch {
      MessageCaller.closeMessage(PENDING_WARNING_KEY);
      handleUpdateFinish(false);
    }
    progressCaller.popById('update-firmware');
  }
};

export const uploadToDevice = async (
  device: IDeviceInfo,
  file: File,
  type: FirmwareType = 'firmware',
): Promise<void> => {
  // Checked and taken before the first await, so two submissions at the same moment cannot both pass
  if (refuseIfFirmwareUploadPending()) return;

  pendingUpload = { name: device.name || device.serial || device.uuid || '' };

  try {
    await selectAndUpload(device, file, type);
  } finally {
    pendingUpload = null;
  }
};
