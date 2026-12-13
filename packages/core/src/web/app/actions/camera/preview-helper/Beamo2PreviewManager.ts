import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { PreviewSpeedLevel } from '@core/app/actions/beambox/constant';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import DoorChecker from '@core/app/actions/camera/preview-helper/DoorChecker';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { bm2FullAreaPerspectiveGrid } from '@core/app/constants/fisheyeCameraConstants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { setExposure } from '@core/helpers/device/camera/cameraExposure';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import versionChecker from '@core/helpers/version-checker';
import type { FisheyeCameraParametersV4, PerspectiveGrid } from '@core/interfaces/FisheyePreview';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import { MessageLevel } from '@core/interfaces/IMessage';
import { ProgressTypes } from '@core/interfaces/IProgress';
import type { PreviewManager } from '@core/interfaces/PreviewManager';

import BasePreviewManager from './BasePreviewManager';
import CalibrationDataMissingError from './CalibrationDataMissingError';
import callWithRetry from './callWithRetry';
import FisheyePreviewManagerV4 from './FisheyePreviewManagerV4';
import handlePreviewSetupError from './handlePreviewSetupError';
import RegionPreviewMixin from './RegionPreviewMixin';

class Beamo2PreviewManager extends RegionPreviewMixin(BasePreviewManager) implements PreviewManager {
  private lineCheckEnabled: boolean = false;
  private fisheyeParams?: FisheyeCameraParametersV4;
  private fisheyePreviewManager?: FisheyePreviewManagerV4;
  private fullAreaGrid = bm2FullAreaPerspectiveGrid;
  // manual preview: the user retries by selecting the camera button again (no auto-continue when the door closes)
  private doorChecker = new DoorChecker({ openErrorMessage: i18n.lang.message.camera.door_opened_preview_retry });
  private originalExposure: null | number = null;
  /** Set by cancel(): stop setup at its next step boundary, or finish the in-flight camera step but draw nothing */
  private cancelled = false;
  protected maxMovementSpeed: [number, number] = [45000, 6000]; // mm/min, speed cap of machine
  protected progressType = ProgressTypes.STEPPING;
  protected _supportedPreviewModes = [PreviewMode.REGION, PreviewMode.FULL_AREA];
  protected _previewMode = PreviewMode.FULL_AREA;

  constructor(device: IDeviceInfo) {
    super(device);
    this.progressId = 'beamo2-preview-manager';
  }

  protected getMovementSpeed = (): number => {
    const previewMovementSpeedLevel = useGlobalPreferenceStore.getState()['preview_movement_speed_level'];

    return match(previewMovementSpeedLevel)
      .with(PreviewSpeedLevel.FAST, () => 21000)
      .with(PreviewSpeedLevel.MEDIUM, () => 18000)
      .with(PreviewSpeedLevel.SLOW, () => 15000)
      .otherwise(() => 15000);
  };

  private handleSetupError = async (error: unknown): Promise<void> => {
    await this.end();
    console.log('Error when setting up beamo2 Preview Manager', error);

    if (!this.silent) handlePreviewSetupError(this.device, error);
  };

  private setUpCamera = async (): Promise<boolean> => {
    try {
      const workarea = getWorkarea(this.device.model, 'fbm2');

      if (!this.fisheyeParams) {
        try {
          this.fisheyeParams = (await deviceMaster.fetchFisheyeParams()) as FisheyeCameraParametersV4;
          // Set total_width and total_height for region preview to use correct region
          this.fisheyeParams.total_width = workarea.width;
          this.fisheyeParams.total_height = workarea.height;
        } catch (err) {
          console.log('Fail to fetchFisheyeParams', err);
          throw new CalibrationDataMissingError();
        }
      }

      this.fisheyePreviewManager =
        this.fisheyePreviewManager ?? new FisheyePreviewManagerV4(this.device, this.fisheyeParams, this.fullAreaGrid);

      const { cameraCenter } = workarea;

      return await this.doorChecker.doorClosedWrapper(
        () =>
          this.fisheyePreviewManager!.setupFisheyePreview({
            cameraPosition: cameraCenter,
            closeMessage: () => this.closeMessage(),
            height: 0,
            isCancelled: () => this.cancelled,
            movementFeedrate: this.getMovementSpeed(),
            shouldKeepInRawMode: true,
            updateMessage: (message: string) => this.showMessage({ content: message }),
            useRegionOffsets: this._previewMode === PreviewMode.FULL_AREA,
          }),
        !this.silent,
      );
    } catch (error) {
      await this.handleSetupError(error);

      return false;
    }
  };

  public setup = async ({
    messagePrefix = '',
    progressId,
    silent = false,
  }: { messagePrefix?: string; progressId?: string; silent?: boolean } = {}): Promise<boolean> => {
    if (progressId) this.progressId = progressId;

    this.silent = silent;
    this.messagePrefix = messagePrefix;

    const { lang } = i18n;

    try {
      this.showMessage({ content: sprintf(lang.message.connectingMachine, this.device.name) });

      await callWithRetry(() => deviceMaster.connectCamera());

      if (this.cancelled) return false;

      const res = await this.setUpCamera();

      return res;
    } catch (error) {
      await this.handleSetupError(error);

      return false;
    } finally {
      this.closeMessage();
    }
  };

  private endCameraPreview = async (disconnectCamera: boolean = true): Promise<void> => {
    const res = await deviceMaster.select(this.device);

    if (res.success) {
      if (deviceMaster.currentControlMode === 'raw') {
        const workarea = getWorkarea(this.device.model, 'fbm2');
        const { cameraRestPosition } = workarea;

        // The park keeps the head out of the camera's view after a preview; a cancelled capture has none, and the
        // rest position is 13 mm from the camera position, so parking would look like driving to the photo spot
        if (cameraRestPosition && !this.cancelled) {
          await deviceMaster.rawMove({
            f: this.getMovementSpeed(),
            x: cameraRestPosition[0],
            y: cameraRestPosition[1],
          });
        }

        await deviceMaster.rawLooseMotor();

        if (this.lineCheckEnabled) await deviceMaster.rawEndLineCheckMode();

        this.showMessage({ content: i18n.lang.message.endingRawMode });
        await deviceMaster.endSubTask();
        this.closeMessage();
      }

      if (disconnectCamera) deviceMaster.disconnectCamera();

      if (this.originalExposure !== null) await setExposure(this.originalExposure);

      // kick acts on whoever holds the machine's task: a silent (background) capture that lost `task raw` to another
      // client would take it away from them, so only a user-started preview releases the machine this way
      if (!this.silent) deviceMaster.kick();
    }
  };

  /** Stop an in-flight setup at its next step (returns false) or discard previewFullWorkarea's photo; call end() once it returns */
  cancel = (): void => {
    this.cancelled = true;
  };

  end = async (): Promise<void> => {
    this.ended = true;
    this.doorChecker.destroy();
    this.closeMessage();

    try {
      await this.endCameraPreview();
    } catch (error) {
      console.log('Failed to end Beamo2PreviewManager', error);
    }
  };

  private checkCameraModeAndReHome = async (): Promise<void> => {
    try {
      const res = await deviceMaster.getInCameraMode();

      if (res.success && !res.data) {
        await deviceMaster.rawHomeCamera();
      }
    } catch (error) {
      console.log('Failed to get camera mode', error);
    }
  };

  public preview = async (
    x: number,
    y: number,
    opts?: { overlapFlag?: number; overlapRatio?: number; silent?: boolean },
  ): Promise<boolean> => {
    await this.checkCameraModeAndReHome();

    return match(this._previewMode)
      .with(PreviewMode.FULL_AREA, () => this.previewFullWorkarea())
      .otherwise(() => this.regionPreviewAtPoint(x, y, opts));
  };

  public previewRegion = async (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    opts?: { overlapRatio?: number; stoppable?: boolean },
  ): Promise<boolean> => {
    await this.checkCameraModeAndReHome();

    return match(this._previewMode)
      .with(PreviewMode.FULL_AREA, () => this.previewFullWorkarea())
      .otherwise(() => this.regionPreviewArea(x1, y1, x2, y2, opts));
  };

  public previewFullWorkarea = async (): Promise<boolean> => {
    if (!this.doorChecker.keepClosed) {
      const res = await this.setUpCamera();

      if (!res) {
        return true;
      }
    } else {
      await this.checkCameraModeAndReHome();
    }

    try {
      this.showMessage({ content: i18n.lang.message.preview.capturing_image });

      let originalAutoExposure: boolean | null = null;

      try {
        const res = await deviceMaster.getCameraExposureAuto();

        if (res?.success) originalAutoExposure = res.data;
      } catch (error) {
        console.error('Failed to get camera exposure auto', error);
      }

      if (originalAutoExposure) {
        try {
          await deviceMaster.setCameraExposureAuto(false);
        } catch (error) {
          console.error('Failed to set camera exposure auto to false', error);
        }
      }

      try {
        const getExposureRes = await deviceMaster.getCameraExposure();

        if (getExposureRes?.success) this.originalExposure = getExposureRes.data;
      } catch (error) {
        console.error('Failed to get camera exposure', error);
      }

      const takePictures = async (useLowResolution = false) => {
        if (this.cancelled) return;

        if (this.originalExposure !== null) {
          try {
            await deviceMaster.setCameraExposure(this.originalExposure + 500);
          } catch (error) {
            console.error('Failed to set exposure setting', error);
          }
        }

        const lightImageUrl = await this.getPhotoFromMachine({ useLowResolution });
        let darkImageUrl: string | undefined;

        if (this.originalExposure !== null) {
          try {
            await deviceMaster.setCameraExposure(this.originalExposure);
          } catch (error) {
            console.error('Failed to set exposure setting', error);
          }

          try {
            darkImageUrl = await this.getPhotoFromMachine({ useLowResolution });
          } catch (error) {
            URL.revokeObjectURL(lightImageUrl);
            throw error;
          }
        }

        return previewModeBackgroundDrawer.drawFullWorkarea(lightImageUrl, {
          isCancelled: () => this.cancelled || this.ended,
          maskUrl: darkImageUrl,
        });
      };

      try {
        // Firmware >= 6.5.3 captures fast enough that the low-res warm-up pass is not needed
        if (
          !versionChecker(this.device.version).meetRequirement('BM2_FAST_CAMERA_CAPTURE') &&
          !(await takePictures(true))
        ) {
          this.closeMessage();

          return false;
        }

        this.showMessage({ content: i18n.lang.message.preview.capturing_image });

        if (!(await takePictures(false))) {
          this.closeMessage();

          return false;
        }
      } finally {
        if (originalAutoExposure !== null) {
          try {
            await deviceMaster.setCameraExposureAuto(originalAutoExposure);
          } catch (error) {
            console.error('Failed to reset auto exposure setting', error);
          }
        }

        this.originalExposure = null;
      }

      if (this.cancelled) {
        this.closeMessage();

        return false;
      }

      this.showMessage({ content: i18n.lang.message.preview.succeeded, duration: 3, level: MessageLevel.SUCCESS });

      return true;
    } catch (error) {
      this.closeMessage();
      throw error;
    }
  };

  switchPreviewMode = async (mode: PreviewMode) => {
    if (this._previewMode === mode) return this._previewMode;

    this.showMessage({ content: i18n.lang.message.camera.switching_camera });

    const cameraCenter = getWorkarea(this.device.model, 'fbm2').cameraCenter!;
    const grid = match<PreviewMode, PerspectiveGrid>(mode)
      .with(PreviewMode.REGION, () => ({
        // offset grid for camera websocket because it is calibrated at camera center
        x: [
          this.regionPreviewGrid.x[0] + cameraCenter[0],
          this.regionPreviewGrid.x[1] + cameraCenter[0],
          this.regionPreviewGrid.x[2],
        ],
        y: [
          this.regionPreviewGrid.y[0] + cameraCenter[1],
          this.regionPreviewGrid.y[1] + cameraCenter[1],
          this.regionPreviewGrid.y[2],
        ],
      }))
      .otherwise(() => this.fullAreaGrid);

    try {
      if (this._previewMode === PreviewMode.FULL_AREA && !previewModeBackgroundDrawer.isClean()) {
        // Load the composite into the backing canvas before dropping the mask, so region tiles retain both exposures.
        const url = await previewModeBackgroundDrawer.getCameraCanvasUrl({ useCache: false });

        try {
          await previewModeBackgroundDrawer.setCanvasUrl(url, { loadToCanvas: true });
        } catch (error) {
          URL.revokeObjectURL(url);
          throw error;
        }
      }

      if (mode === PreviewMode.FULL_AREA) {
        await this.moveTo(cameraCenter[0], cameraCenter[1]);
      }

      await this.fisheyePreviewManager?.updateGrid(grid, mode === PreviewMode.FULL_AREA);
      this._previewMode = mode;
    } finally {
      this.closeMessage();
    }

    return this._previewMode;
  };
}

export default Beamo2PreviewManager;
