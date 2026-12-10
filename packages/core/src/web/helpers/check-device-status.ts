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

const ABORT_PROGRESS_ID = 'device-master-abort';
/** How long the machine gets to go back to idle after an abort before the wait is given up */
const ABORT_WAIT_MS = 30000;
const ABORT_POLL_MS = 1000;

/**
 * Sends the abort, then asks the machine once a second until it reports IDLE, quitting the aborted
 * job on the way (which is what takes the machine back to idle). Resolves false when that has not
 * happened within ABORT_WAIT_MS, counted from the call; the poll is stopped either way, so the caller
 * always gets an answer. It never looks at the progress dialog: hiding the dialog does not end the wait.
 */
const stopJobAndWaitForIdle = (): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    let poll: NodeJS.Timeout | undefined;
    let deadline: NodeJS.Timeout | undefined;
    let isChecking = false;
    let isSettled = false;

    const settle = (isIdle: boolean): void => {
      if (isSettled) return;

      isSettled = true;
      clearInterval(poll);
      clearTimeout(deadline);
      resolve(isIdle);
    };

    const quitAbortedJob = async (): Promise<void> => {
      try {
        await DeviceMaster.quit();
      } catch (error) {
        console.error('Failed to quit the aborted job', error);
      }
    };

    const checkReport = async (): Promise<void> => {
      // a slow answer must not let the questions pile up in the control queue
      if (isChecking) return;

      isChecking = true;

      try {
        const report = await DeviceMaster.getReport();

        if (isSettled) return;

        if (report?.st_id === DeviceConstants.status.ABORTED) {
          setTimeout(quitAbortedJob, 500);
        } else if (report?.st_id === DeviceConstants.status.IDLE) {
          settle(true);
        }
      } catch (error) {
        // one failed report is not an answer: the next tick asks again and the deadline ends the wait
        console.error('Failed to get the machine report after the abort', error);
      } finally {
        isChecking = false;
      }
    };

    const start = async (): Promise<void> => {
      try {
        await DeviceMaster.stop();
      } catch (error) {
        // the machine may still be on its way to aborted: keep asking until the deadline
        console.error('The abort was not confirmed', error);
      }

      if (!isSettled) poll = setInterval(checkReport, ABORT_POLL_MS);
    };

    deadline = setTimeout(() => settle(false), ABORT_WAIT_MS);
    start();
  });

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
        case 'abort': {
          // no `timeout` on the dialog: that only closed it and left the wait running. The wait has its
          // own deadline, and the dialog (shown or hidden by the user) stays until the wait is over
          Progress.openNonstopProgress({ id: ABORT_PROGRESS_ID, message: i18n.lang.message.device_job_stopping });

          const isIdle = await stopJobAndWaitForIdle();

          Progress.popById(ABORT_PROGRESS_ID);

          if (!isIdle) alertCaller.popUpError({ message: i18n.lang.message.device_job_stop_no_response });

          resolve(isIdle);
          break;
        }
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
