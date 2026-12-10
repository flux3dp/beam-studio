/**
 * check device status and action
 */
import { sprintf } from 'sprintf-js';

import backgroundTasks from '@core/helpers/device/background';
import i18n from '@core/helpers/i18n';
import type { MessageIcon } from '@core/interfaces/IAlert';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import alertCaller from '../app/actions/alert-caller';
import previewModeController from '../app/actions/beambox/preview-mode-controller';
import Progress from '../app/actions/progress-caller';
import DeviceConstants from '../app/constants/device-constants';

import DeviceMaster from './device-master';

interface TakeOverQuestion {
  /** Names what the button does ("End Preview", "Disconnect", "Stop job"), never a bare Yes */
  actionLabel: string;
  id?: string;
  message: string;
  messageIcon?: MessageIcon;
  onAction: () => void;
  onCancel: () => void;
}

/**
 * Asks before the machine is taken from whatever is using it. Cancel is the primary button, has the
 * focus (so Enter cancels) and is the one Esc presses; the action is never the default.
 */
const askBeforeTakingOver = ({
  actionLabel,
  id,
  message,
  messageIcon,
  onAction,
  onCancel,
}: TakeOverQuestion): void => {
  alertCaller.popUp({
    buttons: [
      { label: actionLabel, onClick: onAction },
      { autoFocus: true, isDismiss: true, label: i18n.lang.alert.cancel, onClick: onCancel, type: 'primary' },
    ],
    id,
    message,
    messageIcon,
  });
};

/**
 * The job's progress as a whole percentage, from the discovered status (`st_prog`, a 0–1 fraction).
 * Null when the device info says nothing usable: missing, not a number, out of range, or below 1%
 * (0 is also what a machine sends when it reports no progress at all).
 */
const getJobPercentage = ({ st_prog: progress }: IDeviceInfo): null | number => {
  if (typeof progress !== 'number' || !(progress > 0 && progress <= 1)) return null;

  // floored like the top bar's machine button; never "100% done" for a job that is still there
  const percentage = Math.min(Math.floor(progress * 100), 99);

  return percentage >= 1 ? percentage : null;
};

export default async function (device: IDeviceInfo, allowPause?: boolean, forceAbort?: boolean) {
  if (!device) return;

  if (previewModeController.isPreviewMode || previewModeController.isStarting) {
    if (previewModeController.currentDevice?.uuid !== device.uuid) {
      await previewModeController.end();
    } else {
      // this app's own camera preview holds the machine: ending it costs nobody anything
      return new Promise<boolean>((resolve) => {
        askBeforeTakingOver({
          actionLabel: i18n.lang.beambox.left_panel.label.end_preview,
          message: i18n.lang.message.device_in_use_by_preview,
          onAction: async () => {
            await previewModeController.end({ shouldWaitForEnd: true });
            resolve(true);
          },
          onCancel: () => resolve(false),
        });
      });
    }
  }

  if (!(await backgroundTasks.yieldTo(device))) return false;

  // eslint-disable-next-line no-async-promise-executor
  return new Promise<boolean>(async (resolve) => {
    const onYes = async (type: 'abort' | 'kick') => {
      let timer: NodeJS.Timeout;

      const res = await DeviceMaster.select(device);

      if (!res.success) {
        resolve(false);

        return;
      }

      switch (type) {
        case 'kick':
          await DeviceMaster.kick();
          await new Promise((resolve) => setTimeout(resolve, 500));
          resolve(true);
          break;
        case 'abort':
          Progress.openNonstopProgress({
            id: 'device-master-abort',
            timeout: 30000,
          });
          await DeviceMaster.stop();
          timer = setInterval(async () => {
            const report = await DeviceMaster.getReport();

            if (report.st_id === DeviceConstants.status.ABORTED) {
              setTimeout(function () {
                DeviceMaster.quit();
              }, 500);
            } else if (report.st_id === DeviceConstants.status.IDLE) {
              clearInterval(timer);
              Progress.popById('device-master-abort');
              resolve(true);
            }
          }, 1000);
          break;
      }
    };

    const t = i18n.lang.message;

    switch (device.st_id) {
      case null:
      case undefined:
      case DeviceConstants.status.IDLE:
        resolve(true);
        break;
      case DeviceConstants.status.TASK_CARTDRIDGE_IO:
      case DeviceConstants.status.TASK_RAW:
      case DeviceConstants.status.TASK_SCAN:
      case DeviceConstants.status.TASK_MAINTAIN:
      case DeviceConstants.status.TASK_REDLIGHT:
        // held by another connection outside a job (preview, calibration, maintenance): ask to kick it
        askBeforeTakingOver({
          actionLabel: i18n.lang.alert.disconnect,
          id: 'kick',
          message: t.device_in_use_by_connection,
          messageIcon: 'warning',
          onAction: () => onYes('kick'),
          onCancel: () => resolve(false),
        });
        break;
      case DeviceConstants.status.COMPLETED:
      case DeviceConstants.status.ABORTED:
        // quit
        // eslint-disable-next-line no-case-declarations
        const res = await DeviceMaster.select(device);

        if (res.success) {
          await DeviceMaster.quit();
          resolve(true);
        } else {
          resolve(false);
        }

        break;
      case DeviceConstants.status.RUNNING:
      case DeviceConstants.status.PAUSED:
      case DeviceConstants.status.PAUSED_FROM_STARTING:
      case DeviceConstants.status.PAUSED_FROM_RUNNING:
      case DeviceConstants.status.PAUSING_FROM_STARTING:
      case DeviceConstants.status.PAUSING_FROM_RUNNING:
        if (allowPause) {
          resolve(true);
        } else {
          // ask for abort
          if (forceAbort) {
            onYes('abort');
          } else {
            // a job, possibly someone else's, and stopping it cannot be undone: say so, with how far it is
            const percentage = getJobPercentage(device);

            askBeforeTakingOver({
              actionLabel: i18n.lang.monitor.stop_job,
              id: 'abort',
              message:
                percentage === null
                  ? t.device_job_in_progress
                  : sprintf(t.device_job_in_progress_percent, percentage),
              messageIcon: 'warning',
              onAction: () => onYes('abort'),
              onCancel: () => resolve(false),
            });
          }
        }

        break;
      default:
        // device busy
        console.log('Device Busy ', device.st_id);
        alertCaller.popUp({ caption: t.device_busy.caption, message: t.device_busy.message });
        resolve(false);
        break;
    }
  });
}
