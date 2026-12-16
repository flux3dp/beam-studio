import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import canvasEvents from '@core/app/actions/canvas/canvasEvents';
import Dialog from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { getNextStepRequirement, handleNextStep } from '@core/app/components/tutorials/tutorialController';
import TutorialConstants from '@core/app/constants/tutorial-constants';
import { isMonitorChildModalOpen } from '@core/app/contexts/monitorChildModal';
import { isPreparingPreviewScene } from '@core/app/stores/canvas/previewNavigation';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import selectionManager from '@core/app/svgedit/selection';
import textActions from '@core/app/svgedit/text/textactions';
import checkDeviceStatus from '@core/helpers/check-device-status';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import getDevice from '@core/helpers/device/get-device';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import { isCanvasEmpty } from '@core/helpers/layer/checkContent';
import type { ILang } from '@core/interfaces/ILang';

import { checkExportBlockers } from './checkExportBlockers';
import { checkModuleCalibration } from './checkModuleCalibration';
import { exportTask } from './exportTask';
import { handleExportAlerts } from './handleExportAlerts';
import { usePreparingJob } from './preparingJob';

const isRelatedModalsExist = (): boolean => {
  const progressList = [
    'preparing-export',
    'retrieve-image-data',
    'fetch-task-code',
    'fetch-task',
    'upload-scene',
  ] as const;

  return (
    isPreparingPreviewScene() ||
    Dialog.isIdExist('monitor') ||
    progressList.some((id) => progressCaller.checkIdExist(id))
  );
};

export const handleExportClick =
  (lang: ILang) =>
  async (byHandler = false, signal?: AbortSignal): Promise<void> => {
    // A second Start, F2 or Promark button press while a job is being prepared does nothing at all: it
    // must not send another job, and must not run the cleanup below, which would close the first press's
    // spinner and re-arm the Promark button while the first job is still on its way
    if (signal?.aborted || usePreparingJob.getState()) return;

    // F2 with the Dashboard open (a click cannot reach the button behind it) prepares nothing and leaves the
    // camera preview running; when the Dashboard is the uppermost dialog a message says why. The Promark
    // hardware button (byHandler) keeps its own path below.
    if (!byHandler && Dialog.isIdExist('monitor')) {
      if (!Dialog.hasAnyAlertOrProgress() && !isMonitorChildModalOpen()) {
        MessageCaller.openMessage({
          content: lang.monitor.close_dashboard_to_prepare_job,
          duration: 4,
          key: 'monitor.close_dashboard_to_prepare_job',
          level: MessageLevel.INFO,
        });
      }

      return;
    }

    usePreparingJob.setState(true);

    // the canvas being edited is the job: it stays the active one until the job is prepared
    const releaseCanvas = acquireCanvasLock();

    try {
      if (previewModeController.isPreviewMode) await previewModeController.end();

      if (signal?.aborted || isRelatedModalsExist()) return;

      await progressCaller.openNonstopProgress({
        caption: lang.message.preparing_job,
        hideHint: lang.message.hide_job_preparation_hint,
        id: 'preparing-export',
      });

      if (signal?.aborted || isCanvasEmpty()) return;

      promarkButtonHandler.setStatus('preparing');
      // remove all selected elements, to prevent the svg image resource not found
      textActions.clear();
      selectionManager.clearSelection();
      canvasEvents.setSelectedElement(null);

      if (getNextStepRequirement() === TutorialConstants.SEND_FILE) handleNextStep();

      const { device } = await getDevice();

      if (!device || signal?.aborted) return;

      if (!(await checkBlockedSerial(device.serial)) || signal?.aborted) return;

      if (!(await checkExportBlockers(device, lang)) || signal?.aborted) return;

      if (!(await handleExportAlerts(device, lang)) || signal?.aborted) return;

      if (!(await checkDeviceStatus(device)) || signal?.aborted) return;

      await checkModuleCalibration(device, lang);

      if (signal?.aborted) return;

      if (signal) await exportTask(device, byHandler, lang, signal);
      else await exportTask(device, byHandler, lang);
    } finally {
      releaseCanvas();
      usePreparingJob.setState(false);
      progressCaller.popById('preparing-export');
      promarkButtonHandler.handleTaskFinish();
    }
  };
