import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import controller from '@core/app/actions/beambox/preview-mode-controller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import tutorial from '@core/app/components/tutorials/tutorialController';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import TutorialConstants from '@core/app/constants/tutorial-constants';
import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { setupPreviewMode } from '@core/helpers/device/camera/previewMode';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const pointPreview = () => useCameraPreviewStore.getState().pointPreview;

export const isPreviewBusy = () =>
  pointPreview()?.ready === false || controller.isDrawing || controller.isStarting || usePreparingJob.getState();

const stopPointPreview = () => {
  if (!pointPreview()) return;

  setCameraPreviewState({ pointPreview: undefined });

  if (getMouseMode() === 'preview' || getMouseMode() === 'pre_preview') setMouseMode('select');
};

// Escape and other tools already change mouseMode. Never restore the camera after leaving it.
useCanvasStore.subscribe(({ mode, mouseMode }) => {
  if (mode !== CanvasMode.Draw || (mouseMode !== 'preview' && mouseMode !== 'pre_preview')) stopPointPreview();
});

useCameraPreviewStore.subscribe((state, previous) => {
  if (!state.pointPreview) return;

  if (
    (previous.isPreviewMode && !state.isPreviewMode) ||
    (getMouseMode() === 'preview' && state.previewMode !== previous.previewMode)
  ) {
    stopPointPreview();
  }
});

usePreparingJob.subscribe((preparing) => {
  if (preparing) stopPointPreview();
});

eventEmitterFactory.createEventEmitter('top-bar').on('SET_SELECTED_DEVICE', (device: IDeviceInfo | null) => {
  if (device?.uuid !== pointPreview()?.deviceUuid) stopPointPreview();
});

export const previewGesture = async (startX: number, startY: number, x: number, y: number): Promise<void> => {
  const mode = getMouseMode();

  if ((mode !== 'preview' && mode !== 'pre_preview') || isPreviewBusy()) return;

  const isPoint = startX === x && startY === y;
  const isTutorial = () => tutorial.getNextStepRequirement() === TutorialConstants.PREVIEW_PLATFORM;

  if (!isPoint || isTutorial()) {
    setMouseMode('select');

    const callback = () => {
      if (isTutorial()) tutorial.handleNextStep();
    };
    const capture = () => {
      if (!controller.isPreviewMode) return;

      if (isPoint) void controller.preview(x, y, { callback, last: true });
      else void controller.previewRegion(startX, startY, x, y, { callback, stoppable: true });
    };

    if (mode === 'pre_preview') await setupPreviewMode({ callback: capture, fromCanvas: true });
    else capture();

    return;
  }

  const deviceUuid = TopBarController.getSelectedDevice()?.uuid;

  if (!deviceUuid || (mode === 'preview' && controller.currentDevice?.uuid !== deviceUuid)) {
    setMouseMode('select');

    return;
  }

  // Lock before setup awaits device selection. Object identity also guards late responses.
  const request = { deviceUuid, ready: false };

  setCameraPreviewState({ pointPreview: request });

  try {
    if (mode === 'pre_preview') {
      let started = false;

      await setupPreviewMode({
        callback: () => {
          started = true;
        },
        fromCanvas: true,
        isCurrent: (device) => pointPreview() === request && device.uuid === deviceUuid,
      });

      if (!started) return;
    }

    if (pointPreview() !== request || !controller.isPreviewMode || controller.currentDevice?.uuid !== deviceUuid) {
      return;
    }

    const manager = controller.previewManager;

    if (manager?.previewMode !== PreviewMode.REGION && manager?.previewMode !== PreviewMode.PRECISE_REGION) return;

    const success = await controller.preview(x, y, { last: true });

    if (!controller.isPreviewMode || controller.previewManager !== manager) return;

    if (!success) {
      // A manager can return false without throwing. Release the controller's drawing lock too.
      if (controller.isDrawing) await controller.end();

      return;
    }

    if (pointPreview() !== request) return;

    setMouseMode('preview');
    setCameraPreviewState({ pointPreview: { deviceUuid, ready: true } });
  } finally {
    if (pointPreview() === request) stopPointPreview();
  }
};
