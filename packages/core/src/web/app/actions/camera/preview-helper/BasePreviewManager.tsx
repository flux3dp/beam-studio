/* eslint-disable ts/no-unused-vars */
import React from 'react';

import { Button, Typography } from 'antd';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { PreviewSpeedLevel } from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import type { WorkArea, WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import workareaManager from '@core/app/svgedit/workarea';
import alertConfig from '@core/helpers/api/alert-config';
import { CameraFrameError } from '@core/helpers/api/CameraFrameError';
import type { TakePictureOptions } from '@core/helpers/device-master';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import shortcuts from '@core/helpers/shortcuts';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { IMessage } from '@core/interfaces/IMessage';
import type { PreviewManager } from '@core/interfaces/PreviewManager';

import styles from './BasePreviewManager.module.scss';
import callWithRetry from './callWithRetry';

interface Message extends Omit<IMessage, 'level'> {
  level?: MessageLevel;
}

const STOP_BUTTON_ID = 'preview-stop-after-photo';

class BasePreviewManager implements PreviewManager {
  protected device: IDeviceInfo;
  protected progressId: string = 'base-preview-manager';
  protected workarea: WorkAreaModel;
  protected workareaObj: WorkArea;
  protected ended = false;
  private region?: { captured: number; reconnects: number; total: number };
  /** Background use: log instead of popping alerts */
  protected silent = false;
  /** Prepended to string message contents, e.g. "Auto preview: " */
  protected messagePrefix = '';
  protected lastPosition: [number, number] = [0, 0];
  protected movementSpeed: null | number = null; // mm/min
  protected maxMovementSpeed: [number, number] = [18000, 6000]; // mm/min, speed cap of machine
  protected _previewMode = PreviewMode.REGION;
  protected _supportedPreviewModes: PreviewMode[] = [PreviewMode.REGION];

  public get previewMode() {
    return this._previewMode;
  }

  public get supportedPreviewModes() {
    return this._supportedPreviewModes;
  }

  constructor(device: IDeviceInfo) {
    this.device = device;
    this.workarea = workareaManager.model;
    this.workareaObj = getWorkarea(this.workarea);
  }

  protected showMessage = (data: Message): void => {
    // add margin to prevent message display at the draggable area
    const defaultData = { className: styles['mt-24'], duration: 20, key: this.progressId, level: MessageLevel.LOADING };

    MessageCaller.openMessage({
      ...defaultData,
      ...data,
      content: typeof data.content === 'string' ? this.messagePrefix + data.content : data.content,
    });
  };

  protected closeMessage = (): void => {
    MessageCaller.closeMessage(this.progressId);
  };

  protected connectPreviewCamera = async () => {
    const owner = deviceMaster.currentDevice;
    let firstCause: unknown;
    let attempts = 0;

    try {
      return await callWithRetry(
        () => {
          if (owner !== deviceMaster.currentDevice || (attempts && owner?.camera)) {
            throw new Error('Camera connection cancelled');
          }

          attempts += 1;

          return deviceMaster.connectCamera();
        },
        {
          onRetry: (cause) => {
            firstCause ??= cause;

            if (owner !== deviceMaster.currentDevice || owner?.camera) throw cause;
          },
        },
      );
    } catch (cause) {
      const error = new CameraFrameError('connect', firstCause ?? cause);

      error.report.reconnects = Math.max(0, attempts - 1);
      throw error;
    }
  };

  public setup = async (): Promise<boolean> => {
    throw new Error('Method not implemented.');
  };

  public end = async (): Promise<void> => {
    this.ended = true;
    try {
      const res = await deviceMaster.select(this.device);

      deviceMaster.disconnectCamera();

      if (res.success) {
        deviceMaster.kick();
      }
    } catch (error) {
      console.error('Failed to end PreviewManager', error);
    }
  };

  public preview = async (
    x: number,
    y: number,
    opts?: { overlapFlag?: number; overlapRatio?: number; silent?: boolean },
  ): Promise<boolean> => {
    throw new Error('Method not implemented.');
  };

  public previewRegion = async (x1: number, y1: number, x2: number, y2: number): Promise<boolean> => {
    throw new Error('Method not implemented.');
  };

  // for Beam Series, RegionPreviewMixin
  /**
   * Serpentine multi-photo capture with a 1-based "Capturing photo i/n" message that stays up while it runs.
   * Esc stops after the photo in flight; `stoppable` (canvas region capture with 2+ photos) also shows a
   * "Stop after this photo" button doing the same. Stopping only skips the remaining photos: no command is sent.
   */
  previewRegionFromPoints = async (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    {
      getPoints = () => [],
      overlapRatio = 0.05,
      stoppable = false,
    }: {
      getPoints?: () => Array<{ overlapFlag: number; point: [number, number] }>;
      overlapRatio?: number;
      stoppable?: boolean;
    } = {},
  ): Promise<boolean> => {
    const points = getPoints();
    const { lang } = i18n;
    const showStopButton = stoppable && points.length >= 2;

    let isStopped = false;
    let isCompleted = false;
    let currentIndex = 0;

    const renderProgress = () => {
      const status = isStopped
        ? lang.message.preview.stopping_after_photo
        : sprintf(lang.message.preview.capturing_photo_count, currentIndex + 1, points.length);

      if (!showStopButton) return status;

      return (
        <>
          {/* only the text is the live region, so updating it keeps focus on the button */}
          <span aria-live="polite" role="status">
            {status}
          </span>
          <Button
            className={styles['stop-button']}
            disabled={isStopped}
            id={STOP_BUTTON_ID}
            onClick={triggerPause}
            size="small"
          >
            {lang.message.preview.stop_after_photo}
          </Button>
          {!useScreenStore.getState().isMobile && (
            <Typography.Text className={styles['stop-key']} type="secondary">
              Esc
            </Typography.Text>
          )}
        </>
      );
    };
    // duration 0: a slow photo must not let the message close while the capture still runs
    const showProgress = () => this.showMessage({ content: renderProgress(), duration: 0 });

    function triggerPause() {
      if (isStopped) return;

      isStopped = true;
      showProgress();
    }

    const unregisterPauseShortcut = shortcuts.on(['Escape'], triggerPause, { isBlocking: true });

    this.region = { captured: 0, reconnects: 0, total: points.length };

    try {
      for (let i = 0; i < points.length; i += 1) {
        if (this.ended) {
          return false;
        }

        currentIndex = i;
        showProgress();

        const { overlapFlag, point } = points[i];

        const result = await this.preview(point[0], point[1], { overlapFlag, overlapRatio, silent: true });

        if (!result) {
          return false;
        }

        this.region.captured += 1;

        if (isStopped) {
          break;
        }
      }

      if (!isStopped) {
        isCompleted = true;
        this.showMessage({ content: lang.device.completed, duration: 3, level: MessageLevel.SUCCESS });
      }

      return true;
    } catch (error) {
      if (error instanceof CameraFrameError) {
        if (isStopped || this.ended) return true;

        Object.assign(error.report, this.region);
      }

      throw error;
    } finally {
      this.region = undefined;
      unregisterPauseShortcut();

      // stop, error, failed photo or End Preview: take the message down (it no longer closes by itself)
      if (!isCompleted) {
        const stopButton = document.getElementById(STOP_BUTTON_ID);
        const hadFocus = !!stopButton && stopButton.contains(document.activeElement);

        this.closeMessage();

        if (hadFocus) {
          (document.activeElement as HTMLElement | null)?.blur();
          document.getElementById('svgcanvas')?.focus({ preventScroll: true });
        }
      }
    }
  };

  protected getMovementSpeed = (): number => {
    const { 'enable-diode': enableDiode } = useDocumentStore.getState();

    // fixed to 3600 for diode laser
    if (enableDiode && getAddOnInfo(this.workarea).hybridLaser) {
      return 3600;
    }

    // TODO: subscribe to change preview speed on change
    const previewMovementSpeedLevel = useGlobalPreferenceStore.getState()['preview_movement_speed_level'];

    if (previewMovementSpeedLevel === PreviewSpeedLevel.FAST) {
      return 18000;
    }

    if (previewMovementSpeedLevel === PreviewSpeedLevel.MEDIUM) {
      return 14400;
    }

    return 10800;
  };

  /**
   * constrain the preview area
   * @param x x in px
   * @param y y in px
   */
  constrainPreviewXY = (x: number, y: number): { x: number; y: number } => {
    const { pxDisplayHeight, pxHeight, pxWidth: width } = this.workareaObj;
    const height = pxDisplayHeight ?? pxHeight;

    return {
      x: Math.min(Math.max(x, 0), width),
      y: Math.min(Math.max(y, 0), height),
    };
  };

  /**
   * getPhotoAfterMoveTo
   * @param movementX x in mm
   * @param movementY y in mm
   * @returns image blob url of the photo taken
   */
  async getPhotoAfterMoveTo(movementX: number, movementY: number): Promise<string> {
    const moveRes = await this.moveTo(movementX, movementY);

    if (!moveRes) {
      return null;
    }

    return this.getPhotoFromMachine();
  }

  /**
   * Use raw command to move the camera to the target position
   * and wait an estimated time for the camera to take a stable picture
   * @param movementX x in mm
   * @param movementY y in mm
   */
  async moveTo(movementX: number, movementY: number): Promise<boolean> {
    const selectRes = await deviceMaster.select(this.device);

    if (!selectRes.success) {
      return false;
    }

    const control = await deviceMaster.getControl();

    if (control.getMode() !== 'raw') {
      await deviceMaster.enterRawMode();
    }

    if (!this.movementSpeed) {
      this.movementSpeed = this.getMovementSpeed();
    }

    const movement = { f: this.movementSpeed, x: movementX, y: movementY };

    await deviceMaster.rawMove(movement);

    const [lastX, lastY] = this.lastPosition;
    const [distX, distY] = [Math.abs(movementX - lastX), Math.abs(movementY - lastY)];
    const totalDist = Math.hypot(distX, distY);
    // the actual speed is limited by maxSpeedX and maxSpeedY
    const [maxSpeedX, maxSpeedY] = this.maxMovementSpeed;
    let timeToWait = Math.max(distX / maxSpeedX, distY / maxSpeedY, totalDist / this.movementSpeed) * 60000; // min => ms

    // wait for moving camera to take a stable picture, this value need to be optimized
    timeToWait *= 1.2;
    timeToWait += 100;
    this.lastPosition = [movementX, movementY];
    await new Promise<void>((r) => setTimeout(r, timeToWait));

    return true;
  }

  async getPhotoFromMachine(opts: TakePictureOptions = {}): Promise<string> {
    const { lang } = i18n;
    const counts = this.region ?? { captured: 0, reconnects: 0, total: 1 };
    const getFrame = async () => {
      try {
        const result = await deviceMaster.takeOnePicture({
          ...opts,
          onReconnect: () => {
            counts.reconnects += 1;
          },
        });

        if (!result?.imgBlob) throw new CameraFrameError('closed');

        return { ...result, imgBlob: result.imgBlob };
      } catch (cause) {
        const error = CameraFrameError.fromShot(cause);

        Object.assign(error.report, counts);
        throw error;
      }
    };
    const { imgBlob, needCameraCableAlert } = await getFrame();

    if (needCameraCableAlert && !this.silent && !alertConfig.read('skip_camera_cable_alert')) {
      const shouldContinue = await new Promise<boolean>((resolve) => {
        alertCaller.popUp({
          buttonLabels: [lang.message.camera.abort_preview, lang.message.camera.continue_preview],
          callbacks: [() => resolve(false), () => resolve(true)],
          checkbox: {
            callbacks: () => alertConfig.write('skip_camera_cable_alert', true),
            text: lang.alert.dont_show_again,
          },
          id: 'camera_cable_alert',
          // neither answer is a plain "dismiss", so Esc must not pick one
          keyboard: false,
          message: lang.message.camera.camera_cable_unstable,
          primaryButtonIndex: 1,
          type: alertConstants.SHOW_POPUP_WARNING,
        });
      });

      if (!shouldContinue) {
        this.end();

        return null;
      }
    }

    return URL.createObjectURL(imgBlob);
  }
}

export default BasePreviewManager;
