import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import { getWideAngleCameraData } from '@core/app/actions/camera/preview-helper/getWideAngleCameraData';
import handlePreviewSetupError from '@core/app/actions/camera/preview-helper/handlePreviewSetupError';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import tutorialController from '@core/app/components/tutorials/tutorialController';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import DeviceConstants from '@core/app/constants/device-constants';
import tutorialConstants from '@core/app/constants/tutorial-constants';
import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { discoverManager } from '@core/helpers/api/discover';
import showResizeAlert from '@core/helpers/device/fit-device-workarea-alert';
import getDevice from '@core/helpers/device/get-device';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import versionChecker from '@core/helpers/version-checker';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import openDashboard from './openDashboard';

export const endPreviewMode = (): void => {
  try {
    if (previewModeController.isPreviewMode || previewModeController.isStarting) {
      previewModeController.end();
    }
  } catch (error) {
    console.log(error);
  } finally {
    if (tutorialController.getNextStepRequirement() === tutorialConstants.END_PREVIEW_MODE) {
      tutorialController.handleNextStep();
    }

    // eslint-disable-next-line hooks/rules-of-hooks
    FnWrapper.useSelectTool();
  }
};

let isSettingUpPreview = false;

const JOB_ACTIVE_STATUSES = new Set<number>([
  DeviceConstants.status.RUNNING,
  DeviceConstants.status.PAUSED,
  DeviceConstants.status.PAUSED_FROM_STARTING,
  DeviceConstants.status.PAUSED_FROM_RUNNING,
  DeviceConstants.status.PAUSING_FROM_STARTING,
  DeviceConstants.status.PAUSING_FROM_RUNNING,
]);

/**
 * Camera preview must never offer to abort a job: when the machine is running, pausing or paused, show a notice
 * with OK / Open Dashboard instead. The status is the passed device's (getDevice merges a fresh report into it) or
 * its latest discovery entry's; either one being active blocks, so a stale value errs on the side of the notice.
 * Sends nothing to the machine and leaves the job untouched.
 * @returns true when the preview request is blocked (the caller must stop)
 */
export const blockPreviewIfJobActive = async (device: IDeviceInfo): Promise<boolean> => {
  const discovered = discoverManager.getLatestDeviceInfo(device.uuid);

  if (!JOB_ACTIVE_STATUSES.has(device.st_id) && !(discovered && JOB_ACTIVE_STATUSES.has(discovered.st_id))) {
    return false;
  }

  const { lang } = i18n;
  const shouldOpenDashboard = await new Promise<boolean>((resolve) => {
    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: lang.alert.ok, onClick: () => resolve(false), type: 'primary' },
        { label: lang.message.preview.open_dashboard, onClick: () => resolve(true) },
      ],
      caption: lang.beambox.left_panel.label.preview,
      id: 'camera-preview-job-in-progress',
      message: lang.message.preview.job_in_progress,
      onClose: () => resolve(false),
    });
  });

  if (shouldOpenDashboard) void openDashboard(device);

  return true;
};

const MOTION_ACKNOWLEDGED_KEY = 'camera-preview-motion-acknowledged';
/** the motion notice is open: further camera clicks do nothing until it is answered */
let isMotionNoticeOpen = false;

/**
 * Before the first Camera Preview that moves the laser head right away on a machine, say so once.
 * Start records the machine (never asked again); Cancel / Esc records nothing.
 * @returns true to go on with the preview, false when cancelled or the selected machine changed meanwhile
 */
const confirmPreviewMotion = async (device: IDeviceInfo): Promise<boolean> => {
  isMotionNoticeOpen = true;

  try {
    const { lang } = i18n;
    const shouldStart = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttons: [
          { autoFocus: true, isDismiss: true, label: lang.alert.cancel, onClick: () => resolve(false) },
          { label: lang.message.preview.start_preview, onClick: () => resolve(true), type: 'primary' },
        ],
        caption: lang.beambox.left_panel.label.preview,
        id: 'camera-preview-motion-notice',
        message: sprintf(lang.message.preview.motion_notice, device.name),
        onClose: () => resolve(false),
      });
    });

    if (!shouldStart || TopBarController.getSelectedDevice()?.uuid !== device.uuid) return false;

    storage.set(MOTION_ACKNOWLEDGED_KEY, { ...storage.get(MOTION_ACKNOWLEDGED_KEY), [device.uuid]: true });

    return true;
  } finally {
    isMotionNoticeOpen = false;
  }
};

/** end a blocked preview request: back to the select tool with no pending mode or canvas gesture */
const cancelPreviewRequest = () => {
  setCameraPreviewState({ pendingPreviewMode: undefined });
  setMouseMode('select');
};

export const checkCameraOblique = async (device: IDeviceInfo): Promise<boolean> => {
  if (device.model === 'fhx2rf') return true;

  if (device.model === 'fbb2') {
    const vc = versionChecker(device.version);

    if (vc.meetRequirement('BB2_CAMERA_INSTALLATION')) {
      try {
        const res = await deviceMaster.getDeviceSetting('camera_installation');

        return res.status === 'ok' && res.value === '1';
      } catch (err) {
        console.warn('Failed to get camera installation setting', err);
      }
    }
  }

  return false;
};

export const getSupportedPreviewModes = (
  device: IDeviceInfo,
  { hasWideAngleCamera, isCameraOblique }: { hasWideAngleCamera: boolean; isCameraOblique: boolean },
): PreviewMode[] => {
  const modes = [PreviewMode.REGION];

  if (hasWideAngleCamera || device.model === 'fbm2') modes.push(PreviewMode.FULL_AREA);

  if (isCameraOblique) modes.push(PreviewMode.PRECISE_REGION);

  return modes;
};

export const handlePreviewClick = async ({ showModal = false }: { showModal?: boolean } = {}): Promise<boolean> => {
  if (isMotionNoticeOpen) return false;

  if (blockedBySymbolEdit()) return false;

  if (tutorialController.getNextStepRequirement() === tutorialConstants.TO_PREVIEW_MODE) {
    tutorialController.handleNextStep();
  }

  if (previewModeController.isStarting || previewModeController.isDrawing) return false;

  if (previewModeController.isPreviewMode) {
    if (previewModeController.isFullArea) {
      previewModeController.previewFullWorkarea();

      return false;
    }

    setMouseMode('preview');

    return true;
  }

  const { device, isWorkareaMatched } = await getDevice(showModal);

  if (!device || device.model === 'fbg1') return false;

  if (!isWorkareaMatched && !(await showResizeAlert(device!))) return false;

  if (await blockPreviewIfJobActive(device)) {
    cancelPreviewRequest();

    return false;
  }

  const { canPreview, hasWideAngleCamera } = await getWideAngleCameraData(device);
  const isCameraOblique = await checkCameraOblique(device);

  setCameraPreviewState({
    supportedPreviewModes: getSupportedPreviewModes(device, { hasWideAngleCamera, isCameraOblique }),
  });

  if (device.model === 'ado1' || device.model === 'fbm2' || (hasWideAngleCamera && canPreview)) {
    // the head moves as soon as the setup starts: say so once per machine
    if (!storage.get(MOTION_ACKNOWLEDGED_KEY)?.[device.uuid]) {
      if (!(await confirmPreviewMotion(device))) return false;

      // the job may have started while the notice was open
      if (await blockPreviewIfJobActive(device)) {
        cancelPreviewRequest();

        return false;
      }
    }

    setupPreviewMode();

    return false;
  }

  setMouseMode('pre_preview');

  return true;
};

export const setupPreviewMode = async ({
  callback,
  fromCanvas = false,
  isCurrent,
  showModal,
  waitForFullAreaCapture = false,
}: {
  callback?: () => void;
  /** started by a canvas gesture (pre_preview): a running or paused job blocks it with a notice */
  fromCanvas?: boolean;
  /** A point gesture may have been cancelled while waiting for the device. */
  isCurrent?: (device: IDeviceInfo) => boolean;
  showModal?: boolean;
  waitForFullAreaCapture?: boolean;
} = {}) => {
  if (isSettingUpPreview) return;

  isSettingUpPreview = true;

  let device: IDeviceInfo | null = null;

  try {
    const selection = await getDevice(showModal);

    device = selection.device;

    if (!device || device.model === 'fbg1' || (isCurrent && !isCurrent(device))) return;

    if (fromCanvas && (await blockPreviewIfJobActive(device))) {
      if (!isCurrent || isCurrent(device)) cancelPreviewRequest();

      return;
    }

    if (isCurrent && !isCurrent(device)) return;

    if (!(await previewModeController.checkDevice(device)) || (isCurrent && !isCurrent(device))) return;

    if (!selection.isWorkareaMatched && !(await showResizeAlert(device))) return;

    if (isCurrent && !isCurrent(device)) return;

    await previewModeController.start(device);

    if (!previewModeController.isPreviewMode || (isCurrent && !isCurrent(device))) return;

    const { pendingPreviewMode } = useCameraPreviewStore.getState();

    if (pendingPreviewMode && pendingPreviewMode !== previewModeController.previewManager?.previewMode) {
      await previewModeController.switchPreviewMode(pendingPreviewMode);

      if (!previewModeController.isPreviewMode || (isCurrent && !isCurrent(device))) return;
    }

    setCameraPreviewState({ pendingPreviewMode: undefined });

    if (previewModeController.isFullArea) {
      const capture = previewModeController.previewFullWorkarea().then((captured) => {
        if (captured && tutorialController.getNextStepRequirement() === tutorialConstants.PREVIEW_PLATFORM) {
          tutorialController.handleNextStep();
        }
      });

      if (waitForFullAreaCapture) {
        await capture;

        if (!previewModeController.isPreviewMode || (isCurrent && !isCurrent(device))) return;
      }
    }

    callback?.();
  } catch (error) {
    console.error(error);

    if (!device || (isCurrent && !isCurrent(device))) return;

    handlePreviewSetupError(device, error);

    // eslint-disable-next-line hooks/rules-of-hooks
    FnWrapper.useSelectTool();
  } finally {
    isSettingUpPreview = false;
  }
};

useCanvasStore.subscribe(
  (state) => state.mouseMode,
  (mouseMode) => {
    if (mouseMode !== 'preview') {
      if (previewModeController.isPreviewMode) {
        previewModeBackgroundDrawer.clearBoundary();
      }
    } else if (previewModeController.isPreviewMode) {
      previewModeBackgroundDrawer.resetBoundary();
    }
  },
);
