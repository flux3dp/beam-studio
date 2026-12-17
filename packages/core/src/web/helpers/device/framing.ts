import { EventEmitter } from 'eventemitter3';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import constant, { dpmm, galvoModels, promarkModels } from '@core/app/actions/beambox/constant';
import exportFuncs from '@core/app/actions/beambox/export-funcs';
import { fetchFramingTaskCode } from '@core/app/actions/beambox/export-funcs-swiftray';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { sceneToSvgYMm } from '@core/app/components/beambox/InnerEngraving/utils/coordinates';
import { getMaterialShape } from '@core/app/components/beambox/InnerEngraving/utils/material';
import type { AddOnInfo } from '@core/app/constants/addOn';
import { getAddOnInfo } from '@core/app/constants/addOn';
import deviceConstants from '@core/app/constants/device-constants';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import selectionManager from '@core/app/svgedit/selection';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { RotaryInfo } from '@core/helpers/addOn/rotary';
import { getRotaryInfo, getSpinningAxis } from '@core/helpers/addOn/rotary';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import getUtilWS from '@core/helpers/api/utils-ws';
import checkDeviceStatus from '@core/helpers/check-device-status';
import { getBeamGoStartRefusal } from '@core/helpers/device/beamgo/startRefusal';
import DeviceErrorHandler from '@core/helpers/device-error-handler';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import getJobOrigin from '@core/helpers/job-origin';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getAllLayers } from '@core/helpers/layer/layer-helper';
import monitorStatus from '@core/helpers/monitor-status';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { convertVariableText, hasVariableText } from '@core/helpers/variableText';
import versionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo, IReport } from '@core/interfaces/IDevice';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { applyLensProfile, getJobLens } from './promark/apply-lens-profile';

// TODO: add unit test
export const FramingType = {
  AreaCheck: 1,
  Contour: 6,
  Framing: 2,
  Hull: 3,
  /** Inner engraving: the outline of the workpiece rather than of the objects. */
  Material: 7,
  RotateAxis: 4,
  RotateFraming: 5,
} as const;

export type TFramingType = (typeof FramingType)[keyof typeof FramingType];

type Coordinates = {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
};

type Task = { isOutOfBounds?: boolean; points: Array<[number, number]> };

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export const framingOptions = {
  [FramingType.AreaCheck]: {
    description: 'areacheck_desc',
    title: 'area_check',
  },
  [FramingType.Contour]: {
    description: 'contour_desc',
    title: 'contour',
  },
  [FramingType.Framing]: {
    description: 'framing_desc',
    title: 'framing',
  },
  [FramingType.Hull]: {
    description: 'hull_desc',
    title: 'hull',
  },
  [FramingType.Material]: {
    description: 'material_desc',
    title: 'material',
  },
  [FramingType.RotateAxis]: {
    description: 'rotateaxis_desc',
    title: 'rotate_axis',
  },
  [FramingType.RotateFraming]: {
    description: 'rotation_framing_desc',
    title: 'framing',
  },
} as const;

export const getFramingOptions = (device: IDeviceInfo): TFramingType[] => {
  if (device.model === 'fbg1') return [FramingType.Framing];

  if (promarkModels.has(device.model)) {
    const withRotary = Boolean(useDocumentStore.getState().rotary_mode && getAddOnInfo(device.model).rotary);

    if (withRotary) return [FramingType.RotateAxis, FramingType.RotateFraming];

    // hull and contour are raster / vector outlines of 2D artwork, which an inner engraving document
    // has none of; what the user needs to line up is the workpiece and the objects' footprint
    if (isInnerEngravingActive()) return [FramingType.Material, FramingType.Framing];

    return [FramingType.Framing, FramingType.Hull, FramingType.Contour];
  }

  return [FramingType.Framing, FramingType.Hull, FramingType.AreaCheck];
};

/** How many segments a round workpiece's outline is drawn with. */
const MATERIAL_CIRCLE_SEGMENTS = 48;

/**
 * The workpiece outline, in mm — a rectangle for a box, a circle for a cylinder or a sphere.
 *
 * The material is a document setting rather than something on the canvas, so this is the one framing
 * type that does not look at the objects at all.
 *
 * ⚠️ Its position is stored in **scene** coordinates, like everything the 3D canvas edits, so the Y
 * has to be turned into canvas Y here — these points end up as machine positions.
 */
const getMaterialOutline = (): Array<[number, number]> => {
  const state = useDocumentStore.getState();
  const shape = getMaterialShape(state['inner-engraving-shape']);
  const [centerX, centerY] = [state['inner-engraving-x'], sceneToSvgYMm(state['inner-engraving-y'])];

  if (shape === 'box') {
    const [halfWidth, halfDepth] = [state['inner-engraving-width'] / 2, state['inner-engraving-depth'] / 2];
    const corners: Array<[number, number]> = [
      [centerX - halfWidth, centerY - halfDepth],
      [centerX + halfWidth, centerY - halfDepth],
      [centerX + halfWidth, centerY + halfDepth],
      [centerX - halfWidth, centerY + halfDepth],
    ];

    return [...corners, corners[0]];
  }

  const radius = state['inner-engraving-diameter'] / 2;
  const points: Array<[number, number]> = Array.from({ length: MATERIAL_CIRCLE_SEGMENTS }, (_, i) => {
    const angle = (i / MATERIAL_CIRCLE_SEGMENTS) * Math.PI * 2;

    return [centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle)];
  });

  return [...points, points[0]];
};

const getCoords = async (mm?: boolean): Promise<Coordinates> => {
  const revertVariableText = await convertVariableText();
  const coords: Partial<Coordinates> = {
    maxX: undefined,
    maxY: undefined,
    minX: undefined,
    minY: undefined,
  };
  const { maxY: workareaMaxY, minY: workareaMinY, width: workareaWidth } = workareaManager;
  const allLayers = getAllLayers();
  const { dpmm } = constant;

  allLayers.forEach((layer) => {
    if (layer.getAttribute('display') === 'none') {
      return;
    }

    if (getData(layer, 'repeat') === 0) {
      return;
    }

    const bboxs = svgCanvas.getVisibleElementsAndBBoxes([layer]);

    bboxs.forEach(({ bbox, elem }) => {
      const { height, width, x, y } = bbox;
      const right = x + width;
      const bottom = y + height;

      if (
        right < 0 ||
        bottom < workareaMinY ||
        x > workareaWidth ||
        y > workareaMaxY ||
        (width === 0 && height === 0 && elem.tagName === 'g')
      ) {
        return;
      }

      if (coords.minX === undefined || x < coords.minX) {
        coords.minX = x;
      }

      if (coords.minY === undefined || y < coords.minY) {
        coords.minY = y;
      }

      if (coords.maxX === undefined || right > coords.maxX) {
        coords.maxX = right;
      }

      if (coords.maxY === undefined || bottom > coords.maxY) {
        coords.maxY = bottom;
      }
    });
  });

  if (coords.minX !== undefined) {
    const ratio = mm ? dpmm : 1;

    coords.minX = Math.max(coords.minX ?? 0, 0) / ratio;
    coords.minY = Math.max(coords.minY ?? workareaMinY, workareaMinY) / ratio;
    coords.maxX = Math.min(coords.maxX ?? workareaWidth, workareaWidth) / ratio;
    coords.maxY = Math.min(coords.maxY ?? workareaMaxY, workareaMaxY) / ratio;
  }

  revertVariableText?.();

  return coords as Coordinates;
};

const getCanvasImage = async (negative = false): Promise<Blob | null> => {
  const { maxY, minY, width } = workareaManager;

  if (negative && minY >= 0) return null;

  symbolMaker.switchImageSymbolForAll(false);

  const allLayers = getAllLayers()
    .filter((layer) => getData(layer, 'repeat')! > 0)
    .map((layer) => layer.cloneNode(true) as SVGGElement);

  symbolMaker.switchImageSymbolForAll(true);
  allLayers.forEach((layer) => {
    const images = layer.querySelectorAll('image');

    images.forEach((image) => {
      const x = image.getAttribute('x');
      const y = image.getAttribute('y');
      const width = image.getAttribute('width');
      const height = image.getAttribute('height');
      const transform = image.getAttribute('transform');
      const rect = document.createElementNS(NS.SVG, 'rect');

      if (x) rect.setAttribute('x', x);

      if (y) rect.setAttribute('y', y);

      if (width) rect.setAttribute('width', width);

      if (height) rect.setAttribute('height', height);

      if (transform) rect.setAttribute('transform', transform);

      image.replaceWith(rect);
    });
  });

  const svgDefs = findDefs();
  const height = negative ? -minY : maxY;
  const y = negative ? minY : 0;
  const svgString = `
    <svg
      width="${width}"
      height="${height}"
      viewBox="0 ${y} ${width} ${height}"
      xmlns:svg="http://www.w3.org/2000/svg"
      xmlns="http://www.w3.org/2000/svg"
      xmlns:xlink="http://www.w3.org/1999/xlink"
    >
      ${svgDefs.outerHTML}
      ${allLayers.map((layer) => layer.outerHTML).join('')}
    </svg>`;
  const canvas = await svgStringToCanvas(svgString, width, height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);

  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
};

const getConvexHull = async (imgBlob: Blob): Promise<Array<[number, number]>> => getUtilWS().getConvexHull(imgBlob);

const getAreaCheckTask = async (
  device: IDeviceInfo,
  jobOrigin: null | undefined | { x: number; y: number },
): Promise<Array<[number, number]>> => {
  try {
    const metadata = await exportFuncs.getMetadata(device);

    if (metadata?.max_x) {
      // compensate job origin
      const { x = 0, y = 0 } = jobOrigin || {};
      const minX = Number.parseFloat(metadata.min_x) + x;
      const minY = Number.parseFloat(metadata.min_y) + y;
      const maxX = Number.parseFloat(metadata.max_x) + x;
      const maxY = Number.parseFloat(metadata.max_y) + y;
      const res: Array<[number, number]> = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
        [minX, minY],
      ];

      return res;
    }

    return [];
  } catch (err) {
    console.error('Failed to get task metadata', err);

    return [];
  }
};

// Promark rotary red light
const ROTARY_POLL_MS = 300;
/** a "completed" report this soon after a start is taken for the previous round's */
const ROTARY_ROUND_SETTLE_MS = 1500;
/** a stop waits for the round when it has at most this long to go (Swiftray knows how long that is) */
const ROTARY_FINISH_ROUND_MS = 2000;

class FramingTaskManager extends EventEmitter {
  private device: IDeviceInfo;
  private messageKey: string;
  private addOnInfo: AddOnInfo;
  private isAdor = false;
  private isFcodeV2 = false;
  private isPromark = false;
  private isGalvo = false;
  private isProcessing = false;
  private isBeamo2 = false;
  private isWorking = false;
  private interrupted = false;
  private run = 0; // a stop moves it on, so a start still waiting on the machine knows it is no longer wanted
  private rotaryInfo: RotaryInfo = null;
  private enabledInfo: {
    '24v': boolean;
    lineCheckMode: boolean;
    rotary: boolean;
  } = {
    '24v': false,
    lineCheckMode: false,
    rotary: false,
  };
  private jobOrigin?: null | { x: number; y: number } = undefined; // x, y in mm
  private vc: ReturnType<typeof versionChecker>;
  private curPos: { a: number; x: number; y: number } = { a: 0, x: 0, y: 0 };
  private movementFeedrate = 6000; // mm/min
  private lowPower = 0;
  private taskCache: { [type in TFramingType]?: Task } = {};
  private taskCodeCache: { [type in TFramingType]?: string } = {};
  private taskPoints: Array<[number, number]> = [];
  private initialized = false;
  private withVT = false;
  private shouldCheckDoor = false;
  // Promark rotary red light. Swiftray repeats the round by itself when asked to (it answers
  // `loop: true`); one that does not runs a single round per request, and the next is sent from here.
  private rotaryRound: null | { seenRunning: boolean; startedAt: number } = null;
  /** a stop was asked for near the end of a round and waits for the round to complete */
  private finishingRound = false;
  /** a stop of the rotary red light was asked of Swiftray and has not been answered yet */
  private stoppingRound = false;
  /** the request that cuts the red light right away, while it is on its way */
  private cuttingRun: null | Promise<void> = null;
  /** whether a completed round is followed by another; may change while a round runs */
  private rotaryLoop = false;
  /** Swiftray repeats the job in progress by itself */
  private swiftrayLoops = false;
  private rotaryPollTimer: null | ReturnType<typeof setTimeout> = null;
  private rotaryRoundEndWaiters: Array<() => void> = [];

  constructor(device: IDeviceInfo, messageKey = 'framing-task') {
    super();
    this.device = device;
    this.messageKey = messageKey;
    this.addOnInfo = getAddOnInfo(this.device.model);
    this.resetEnabledInfo();
    this.vc = versionChecker(device.version);
    this.isAdor = constant.adorModels.includes(device.model);
    this.isPromark = promarkModels.has(device.model);
    this.isGalvo = galvoModels.has(device.model);
    this.isBeamo2 = device.model === 'fbm2';
    this.isFcodeV2 = constant.fcodeV2Models.has(device.model);
    this.withVT = hasVariableText();
  }

  private calculateJobOrigin = async (): Promise<void> => {
    if (this.jobOrigin === undefined) {
      if (
        useDocumentStore.getState()['enable-job-origin'] &&
        this.addOnInfo.jobOrigin &&
        this.vc.meetRequirement(this.isAdor ? 'ADOR_JOB_ORIGIN' : 'JOB_ORIGIN')
      ) {
        this.jobOrigin = await getJobOrigin();
      } else {
        this.jobOrigin = null;
      }

      this.rotaryInfo = getRotaryInfo(this.device.model, { axisInMm: true, forceY: this.jobOrigin?.y });
    }
  };

  private resetEnabledInfo = () => {
    this.enabledInfo = {
      '24v': false,
      lineCheckMode: false,
      rotary: false,
    };
  };

  private changeWorkingStatus = (status: boolean): void => {
    this.isWorking = status;
    this.emit('status-change', status);
  };

  private onSwiftrayDisconnected = (): void => {
    this.clearRotaryLoop();
    this.changeWorkingStatus(false);
  };

  /** Drops the rotary round chain and lets a stop that was waiting for the round go on. */
  private clearRotaryLoop = (): void => {
    if (this.rotaryPollTimer) clearTimeout(this.rotaryPollTimer);

    this.rotaryPollTimer = null;
    this.rotaryRound = null;

    if (this.finishingRound) this.closeMessage();

    this.finishingRound = false;

    const waiters = this.rotaryRoundEndWaiters;

    this.rotaryRoundEndWaiters = [];
    waiters.forEach((resolve) => resolve());
  };

  private endRotaryLoop = (): void => {
    this.closeMessage();
    this.clearRotaryLoop();
    swiftrayClient.off('disconnected', this.onSwiftrayDisconnected);
    this.changeWorkingStatus(false);
  };

  /**
   * Watches the rotary red light job that was just started, until it is over. A Swiftray that
   * repeats the round by itself keeps the job running until it is stopped or told to end with its
   * round. With one that does not, the job is over after one round and the next is sent from here,
   * unless repeating is off or the run was aborted.
   */
  private watchRotaryRound = (startRound: () => Promise<void>): void => {
    const round = { seenRunning: false, startedAt: Date.now() };
    const isCurrent = () => this.isWorking && this.rotaryRound === round;
    const schedule = () => {
      this.rotaryPollTimer = setTimeout(tick, ROTARY_POLL_MS);
    };
    const tick = async () => {
      if (!isCurrent()) return;

      let report: IReport;

      try {
        report = await deviceMaster.getReport();
      } catch (error) {
        console.error('Failed to get the report of the rotary red light run', error);

        if (isCurrent()) schedule();

        return;
      }

      if (!isCurrent()) return;

      if (report.st_id === deviceConstants.status.RUNNING && !round.seenRunning) {
        round.seenRunning = true;

        // the first round may take a while to start, the calculating message stays until it runs
        if (!this.finishingRound) this.closeMessage();
      }

      const elapsed = Date.now() - round.startedAt;

      // Right after a start the report may still be the previous round's "completed"; it counts
      // once this round was seen running, or after a while for a round shorter than the polling.
      if (!monitorStatus.isAbortedOrCompleted(report) || (!round.seenRunning && elapsed < ROTARY_ROUND_SETTLE_MS)) {
        schedule();

        return;
      }

      // A stop is on its way to Swiftray: no round is sent after it. Its answer either ends the
      // watching or leaves this round to be seen completed on a later tick.
      if (this.stoppingRound) {
        schedule();

        return;
      }

      if (
        report.st_id !== deviceConstants.status.COMPLETED ||
        this.finishingRound ||
        !this.rotaryLoop ||
        this.swiftrayLoops
      ) {
        this.endRotaryLoop();

        return;
      }

      try {
        await startRound();
      } catch (error) {
        console.error('Failed to start the next rotary red light round', error);

        if (isCurrent()) this.endRotaryLoop();

        return;
      }

      if (!isCurrent()) {
        // stopped while the request was on its way, so the stop came before this round existed
        if (!this.isWorking) await deviceMaster.stopFraming();

        return;
      }

      this.watchRotaryRound(startRound);
    };

    this.rotaryRound = round;
    schedule();
  };

  /**
   * Turns repeating of the Promark rotary red light on or off, also while it runs: turned on, the
   * round in progress is followed by another; turned off, the round in progress is the last one.
   */
  public setLoop = (loop: boolean): void => {
    this.rotaryLoop = loop;

    // Not once a stop was asked for, answered or not: turning repeating back on there would take
    // the ending away from Swiftray, and the stop would wait for a job that goes on.
    if (this.isWorking && this.rotaryRound && !this.finishingRound && !this.stoppingRound) {
      void this.syncRotaryLoop();
    }
  };

  /** Tells Swiftray about repeating changed in mid run, and learns whether it does the repeating. */
  private syncRotaryLoop = async (): Promise<void> => {
    const loop = this.rotaryLoop;

    try {
      const res = await deviceMaster.setFramingLoop(loop);

      // `loop` is missing from a Swiftray that runs one round per request: the next is sent from here
      if (this.rotaryLoop === loop) this.swiftrayLoops = res?.loop === true;
    } catch (error) {
      console.error('Failed to change repeating of the rotary red light', error);
    }
  };

  public startPromarkFraming = async (
    noRotation: boolean,
    taskCode?: string,
    framingPower?: number,
  ): Promise<boolean> => {
    if (this.interrupted) {
      return false;
    }

    const { run } = this;

    swiftrayClient.on('disconnected', this.onSwiftrayDisconnected);

    if (this.isWorking) {
      return false;
    }

    if (this.rotaryInfo && !noRotation && !swiftrayClient.checkVersion('PROMARK_ROTARY')) {
      return false;
    }

    this.changeWorkingStatus(true);
    // nothing of an earlier rotary run may decide how this one is stopped
    this.rotaryRound = null;
    this.finishingRound = false;
    this.swiftrayLoops = false;

    const deviceStatus = await checkDeviceStatus(this.device);

    // Stopped while waiting, here and after each wait below: the state now belongs to the next start.
    if (run !== this.run) return false;

    if (!deviceStatus) {
      this.changeWorkingStatus(false);

      return false;
    }

    // Sent before every red light run, never assumed from an earlier one: another tab, a job or the
    // settings dialog may have changed the lens on the machine since. The frame is drawn from the
    // current canvas, so it is the document's lens, with the red dot correction on top.
    this.showMessage(i18n.lang.message.connecting);

    const lensApplied = !this.isPromark || (await applyLensProfile(deviceMaster, this.device, { redDot: true }));

    if (run !== this.run) return false;

    if (!lensApplied) {
      // refused: a job is starting or running, so the red light would run on its lens
      this.closeMessage();
      this.changeWorkingStatus(false);

      return false;
    }

    if (this.interrupted) {
      this.closeMessage();

      return false;
    }

    // The same lens goes along with the start: Swiftray applies it in the request that starts the red
    // light, so a lens another tab writes after the one above cannot end up under this run.
    const lens = this.isPromark ? getJobLens(this.device, { redDot: true }) : undefined;
    // only the Promark turns a rotary under the red light
    const withRotary = this.isPromark && Boolean(this.rotaryInfo) && !noRotation;

    const startRun = async () => {
      if (taskCode) {
        await deviceMaster.startFraming({ taskCode, ...(this.isPromark ? {} : { framingPower }) }, lens);
      } else if (!withRotary) {
        await deviceMaster.startFraming(
          {
            points: this.isPromark ? [this.taskPoints[0], this.taskPoints[2]] : this.taskPoints,
            rotaryInfo: null,
            ...(this.isPromark ? {} : { framingPower }),
          },
          lens,
        );
      } else {
        const loop = this.rotaryLoop;
        const res = await deviceMaster.startFraming(
          { loop, points: [this.taskPoints[0], this.taskPoints[2]], rotaryInfo: this.rotaryInfo },
          lens,
        );

        this.swiftrayLoops = res?.loop === true;

        // changed while the request was on its way: the job was started with the old choice
        if (this.rotaryLoop !== loop && this.isWorking) void this.syncRotaryLoop();
      }
    };

    try {
      if (!taskCode) this.showMessage(i18n.lang.framing.calculating_task, 0);

      await startRun();
    } catch (error) {
      if (run !== this.run) return false;

      // refused: a job is still running or the lens could not be applied, so nothing was started
      console.error('Failed to start the red light run', error);
      this.closeMessage();
      this.changeWorkingStatus(false);

      // BeamGo refuses with a reason the user has to act on (field size, door, tilt), so say why.
      if (this.device.model === 'fbg1') {
        alertCaller.popUpError({
          message:
            getBeamGoStartRefusal(this.device, error) ??
            DeviceErrorHandler.translate((error as { error?: string[] })?.error ?? String(error)),
        });
      }

      return false;
    }

    if (run !== this.run || !this.isWorking || this.interrupted) {
      // Stopped while the start was on its way: that stop may have reached Swiftray before the job
      // existed, so it is sent again, and no round is watched.
      this.closeMessage();

      try {
        await deviceMaster.stopFraming();
      } catch (error) {
        console.error('Failed to stop the red light that was started during a stop', error);
      }

      return false;
    }

    if (withRotary) {
      this.watchRotaryRound(startRun);
      // max 5s of calculating message, in case the run is never reported as running
      setTimeout(() => {
        if (!this.finishingRound) this.closeMessage();
      }, 5000);
    } else {
      setTimeout(() => this.closeMessage(), 1000);
    }

    return true;
  };

  /**
   * Stops the red light. For a rotary run Swiftray decides: a round that is about to end is left to
   * end, so the axis is back where it started and the job completes by itself; one with longer to go
   * is cut right away, which leaves the axis where it was (the next run then starts from there).
   * Asking again while it waits for the round cuts it right away.
   */
  public stopPromarkFraming = async (): Promise<void> => {
    if (!this.isWorking) {
      swiftrayClient.off('disconnected', this.onSwiftrayDisconnected);

      return;
    }

    let stopped = false;

    // Asked again before the first stop was answered: that one goes on to cut right away below.
    if (this.rotaryRound && !this.finishingRound && !this.stoppingRound) {
      const { run } = this;
      let finishing = false;

      this.stoppingRound = true;

      try {
        const res = await deviceMaster.stopFraming({ finishRoundWithinMs: ROTARY_FINISH_ROUND_MS });

        stopped = true;
        // not on a Swiftray that does not know the option: it has stopped the red light
        finishing = res?.finishing === true;
      } catch (error) {
        console.error('Failed to stop the rotary red light', error);
      } finally {
        this.stoppingRound = false;
      }

      // Cut by a second stop in the meantime: whatever this one was answered no longer counts, and
      // the state may already belong to a later start. Only wait for that cut to be confirmed.
      if (run !== this.run) {
        await this.waitForCut();

        return;
      }

      if (finishing && this.isWorking && this.rotaryRound) {
        this.finishingRound = true;
        this.showMessage(i18n.lang.framing.finishing_round, 0);
        await new Promise<void>((resolve) => this.rotaryRoundEndWaiters.push(resolve));
        this.interrupted = true;
        // woken by a second stop rather than by the round ending: back only once that one is through
        await this.waitForCut();

        return;
      }
    }

    swiftrayClient.off('disconnected', this.onSwiftrayDisconnected);
    this.clearRotaryLoop();
    // before the request: a start still waiting on the machine must see it and not begin after the stop
    this.interrupted = true;
    this.run += 1;

    // BeamGo: Swiftray stops and clears only a red-light run, never a job another tab has started since
    if (!stopped) {
      const cut = (async () => {
        await deviceMaster.stopFraming();
      })();

      this.cuttingRun = cut;

      try {
        await cut;
      } finally {
        if (this.cuttingRun === cut) this.cuttingRun = null;
      }
    }

    this.changeWorkingStatus(false);
  };

  /** Waits for a cut of the red light that is on its way; its failure is the business of who asked for it. */
  private waitForCut = async (): Promise<void> => {
    try {
      await this.cuttingRun;
    } catch {
      // reported to the caller that asked for the cut
    }
  };

  /**
   * Takes the red dot correction back off after the red light. Laser tasks send their own lens before
   * they start, so this only keeps the machine from being left on red light parameters.
   */
  public resetPromarkParams = async (): Promise<void> => {
    if (this.isPromark) await applyLensProfile(deviceMaster, this.device);
  };

  private moveTo = async ({
    a,
    f = this.movementFeedrate,
    wait,
    x,
    y,
  }: {
    a?: number;
    f?: number;
    wait?: boolean;
    x?: number;
    y?: number;
  }) => {
    let xDist = 0;
    let yDist = 0;
    const moveTarget = { a, f, x, y };

    if (moveTarget.x !== undefined) {
      if (this.jobOrigin) {
        moveTarget.x -= this.jobOrigin.x;
      }

      xDist = moveTarget.x - this.curPos.x;
      this.curPos.x = moveTarget.x;
    }

    if (moveTarget.y !== undefined) {
      if (this.enabledInfo.rotary) {
        moveTarget.y = this.rotaryInfo!.yRatio * (moveTarget.y - this.rotaryInfo!.y) + this.rotaryInfo!.y;
      }

      if (this.jobOrigin) {
        moveTarget.y -= this.jobOrigin.y;
      }

      yDist = moveTarget.y - this.curPos.y;
      this.curPos.y = moveTarget.y;
    } else if (moveTarget.a !== undefined) {
      if (this.enabledInfo.rotary) {
        moveTarget.a = this.rotaryInfo!.yRatio * (moveTarget.a - this.rotaryInfo!.y) + this.rotaryInfo!.y;
      }

      if (this.jobOrigin) {
        moveTarget.a -= this.jobOrigin.y;
      }

      yDist = moveTarget.a - this.curPos.a;
      this.curPos.a = moveTarget.a;
    }

    await deviceMaster.rawMove(moveTarget);

    if (wait) {
      const totalDist = Math.sqrt(xDist ** 2 + yDist ** 2);
      const time = (totalDist / f) * 60 * 1000;

      await new Promise((resolve) => setTimeout(resolve, time));
    }
  };

  private generateTaskCode = async (type: TFramingType): Promise<null | string> => {
    if (this.taskCodeCache[type] && !this.withVT) {
      return this.taskCodeCache[type];
    }

    selectionManager.clearSelection();

    if (type === FramingType.Contour) {
      const taskCode = await fetchFramingTaskCode(false);

      if (taskCode) {
        this.taskCodeCache[type] = taskCode;
      }

      return taskCode;
    } else if (type === FramingType.Hull) {
      const taskCode = await fetchFramingTaskCode(true);

      if (taskCode) {
        this.taskCodeCache[type] = taskCode;
      }

      return taskCode;
    }

    throw new Error('Not implemented');
  };

  private generateTaskPoints = async (type: TFramingType): Promise<Array<[number, number]>> => {
    if (this.taskCache[type] && !this.withVT) {
      return this.taskCache[type].points;
    }

    selectionManager.clearSelection();

    if (type === FramingType.Framing || type === FramingType.RotateFraming) {
      const coords = await getCoords(true);
      let isOutOfBounds = false;

      if (coords.minX === undefined) {
        return [];
      }

      if (coords.minY < 0) {
        isOutOfBounds = true;
        coords.minY = 0;
      }

      const res: Array<[number, number]> =
        coords.maxY < 0
          ? []
          : [
              [coords.minX, coords.minY],
              [coords.maxX, coords.minY],
              [coords.maxX, coords.maxY],
              [coords.minX, coords.maxY],
              [coords.minX, coords.minY],
            ];

      this.taskCache[type] = { isOutOfBounds, points: res };

      return res;
    }

    if (type === FramingType.Material) {
      const res = getMaterialOutline();

      if (res.length > 0) this.taskCache[type] = { points: res };

      return res;
    }

    if (type === FramingType.Hull) {
      const image = await getCanvasImage();

      if (!image) return [];

      const points = await getConvexHull(image);

      if (points.length === 0) return [];

      const res: Array<[number, number]> = points.map(([x, y]) => [x / constant.dpmm, y / constant.dpmm]);

      res.push(res[0]);

      let isOutOfBounds = false;
      const topImage = await getCanvasImage(true);

      if (topImage) {
        const res2 = await getConvexHull(topImage);

        isOutOfBounds = res2.length > 0;
      }

      this.taskCache[type] = { isOutOfBounds, points: res };

      return res;
    }

    if (type === FramingType.AreaCheck) {
      const res = await getAreaCheckTask(this.device, this.jobOrigin);

      if (res.length > 0) {
        this.taskCache[type] = { points: res };
      }

      return res;
    }

    if (type === FramingType.RotateAxis) {
      if (this.rotaryInfo?.y === undefined) {
        return [];
      }

      const { width } = workareaManager;

      const res: Array<[number, number]> = [
        [0, this.rotaryInfo.y],
        [width / constant.dpmm, this.rotaryInfo.y],
        [width / constant.dpmm, this.rotaryInfo.y],
        [0, this.rotaryInfo.y],
        [0, this.rotaryInfo.y],
      ];

      this.taskCache[type] = { points: res };

      return res;
    }

    throw new Error('Not implemented');
  };

  private isInDangerZone = () => {
    if (!this.isBeamo2) return false;

    // For beamo2, moving through certain area requires door closed
    // Condition 1: Y < 20
    // Condition 2: Y < 60 and X > 320
    // Only checks the rectangular bounding area of points to simplify the calculation
    if (this.rotaryInfo) {
      if (this.rotaryInfo.y < 20) return true;

      if (this.rotaryInfo.y < 60) return this.taskPoints.some(([x]) => x > 320);
    } else {
      let yDanger = false;
      let xDanger = false;

      for (const [x, y] of this.taskPoints) {
        if (y < 20) return true;

        if (y < 60) yDanger = true;

        if (x > 320) xDanger = true;

        if (yDanger && xDanger) return true;
      }
    }

    return false;
  };

  private checkDoor = async () => {
    if (!this.shouldCheckDoor) return true;

    let isDoorClosed: boolean;

    if (deviceMaster.currentControlMode === 'raw') {
      // During raw line check mode, previous command may complete without waiting for ok msg
      // Manually wait for ok msg of previous command
      await new Promise((resolve) => setTimeout(resolve, 200));

      const { interlock } = await deviceMaster.rawGetDoorOpen();

      isDoorClosed = interlock === 0;
    } else {
      const res = await deviceMaster.getDoorOpen();

      isDoorClosed = res.value === '0';
    }

    if (!isDoorClosed) {
      alertCaller.popUpError({
        caption: i18n.lang.message.camera.door_opened,
        message: i18n.lang.topbar.alerts.close_door_before_framing,
      });
      this.stopFraming();
    }

    return isDoorClosed;
  };

  private initTask = async () => {
    const selectRes = await deviceMaster.select(this.device);

    if (!selectRes.success) return;

    const deviceStatus = await checkDeviceStatus(this.device);

    if (!deviceStatus) return;

    const { lang } = i18n;

    this.showMessage(sprintf(lang.message.connectingMachine, this.device.name));
    this.resetEnabledInfo();
    this.curPos = { a: 0, x: 0, y: 0 };

    const spinningAxis = getSpinningAxis(this.device.model, {
      jobOriginY: this.jobOrigin?.y,
      reverse: useGlobalPreferenceStore.getState()['reverse-engraving'],
    });

    this.rotaryInfo = spinningAxis && {
      useAAxis: this.isFcodeV2,
      y: spinningAxis.spin / dpmm,
      yRatio: spinningAxis.ratio,
    };

    this.shouldCheckDoor = this.isInDangerZone();
  };

  private setLowPowerValue = async (settingValue: number) => {
    this.lowPower = 0;

    if (this.isAdor && settingValue > 0) {
      if (deviceMaster.currentControlMode !== '') await deviceMaster.endSubTask();

      const t = i18n.lang.topbar.alerts;
      let warningMessage = '';
      const deviceDetailInfo = await deviceMaster.getDeviceDetailInfo();
      const headType = Number.parseInt(deviceDetailInfo.head_type, 10);

      if ([LayerModule.LASER_10W_DIODE, LayerModule.LASER_20W_DIODE].includes(headType)) {
        this.lowPower = settingValue * 10; // mapping 0~100 to 0~1000
      } else if (headType === 0) {
        warningMessage = t.headtype_none + t.install_correct_headtype;
      } else if (Object.values(LayerModule).includes(headType)) {
        warningMessage = t.headtype_mismatch + t.install_correct_headtype;
      } else {
        warningMessage = t.headtype_unknown + t.install_correct_headtype;
      }

      if (this.lowPower > 0) {
        try {
          const res = await deviceMaster.getDoorOpen();
          const isDoorOpened = res.value === '1';

          if (isDoorOpened) {
            warningMessage = t.door_opened;
          }
        } catch (error) {
          console.error(error);
          warningMessage = t.fail_to_get_door_status;
        }
      }

      if (warningMessage) {
        MessageCaller.openMessage({
          content: warningMessage,
          key: 'low-laser-warning',
          level: MessageLevel.INFO,
        });
      }
    }
  };

  private setupTask = async () => {
    const { lang } = i18n;

    this.showMessage(lang.message.enteringRawMode);
    await deviceMaster.enterRawMode();
    this.showMessage(lang.message.exitingRotaryMode);
    await deviceMaster.rawSetRotary(false);
    this.showMessage(lang.message.homing);

    if (this.isAdor && this.rotaryInfo) {
      await deviceMaster.rawHomeZ();
    }

    if (this.jobOrigin) {
      await deviceMaster.rawUnlock();
      await deviceMaster.rawSetOrigin();
    } else if (!this.initialized) {
      await deviceMaster.rawHome();
      this.initialized = true;
    }

    if (
      (!this.isAdor && this.vc.meetRequirement('MAINTAIN_WITH_LINECHECK')) ||
      (this.isAdor && this.vc.meetRequirement('ADOR_RELEASE'))
    ) {
      await deviceMaster.rawStartLineCheckMode();
      this.enabledInfo.lineCheckMode = true;
    }

    this.showMessage(lang.message.turningOffFan);
    await deviceMaster.rawSetFan(false);
    this.showMessage(lang.message.turningOffAirPump);
    await deviceMaster.rawSetAirPump(false);

    if (!this.isAdor) await deviceMaster.rawSetWaterPump(false);

    this.closeMessage();

    if (this.rotaryInfo) {
      const { y } = this.rotaryInfo;

      if (this.isAdor) {
        if (this.taskPoints.length > 0) {
          const [fistPoint] = this.taskPoints;

          await this.moveTo({ x: fistPoint[0] });
        }

        await this.moveTo({ y });
        await deviceMaster.rawMoveZRelToLastHome(0);
      } else if (this.jobOrigin) {
        await this.moveTo({ x: this.jobOrigin.x, y });
      } else {
        await this.moveTo({ x: 0, y });
      }

      await deviceMaster.rawSetRotary(true);
      this.curPos.a = y;
      this.enabledInfo.rotary = true;
    }
  };

  private endTask = async () => {
    if (deviceMaster.currentControlMode === 'raw') {
      const { enabledInfo } = this;

      if (enabledInfo.lineCheckMode) {
        await deviceMaster.rawEndLineCheckMode();
      }

      if (enabledInfo.rotary) {
        await deviceMaster.rawSetRotary(false);
      }

      if (this.addOnInfo.redLight) {
        await deviceMaster.rawSetRedLight(true);
      }

      await deviceMaster.rawSetLaser({ on: false, s: 0 });

      if (enabledInfo['24v']) {
        await deviceMaster.rawSet24V(false);
      }

      if (this.jobOrigin) {
        await deviceMaster.rawLooseMotor();
        await deviceMaster.endSubTask();
      }
    }
  };

  public destroy = async () => {
    await this.stopFraming();

    if (!this.jobOrigin && this.initialized && !this.isGalvo) {
      if (deviceMaster.currentControlMode !== 'raw') await deviceMaster.enterRawMode();

      await deviceMaster.rawLooseMotor();
      await deviceMaster.endSubTask();
    }

    this.closeMessage();
    this.removeAllListeners();
  };

  private performTask = async (loop = false) => {
    const { jobOrigin, rotaryInfo, taskPoints } = this;

    if (taskPoints.length === 0) {
      return;
    }

    const yKey = rotaryInfo?.useAAxis ? 'a' : 'y';

    if (this.addOnInfo.redLight) {
      await deviceMaster.rawSetRedLight(false);
    }

    await this.moveTo({ wait: true, x: taskPoints[0][0], [yKey]: taskPoints[0][1] });

    if (this.interrupted) {
      return;
    }

    if (this.addOnInfo.redLight) {
      await deviceMaster.rawSetRedLight(true);
    } else if (this.lowPower > 0) {
      await deviceMaster.rawSetLaser({ on: true, s: this.lowPower });
      await deviceMaster.rawSet24V(true);
      this.enabledInfo['24v'] = true;
    }

    if (this.interrupted) {
      return;
    }

    for (let i = 1; i < taskPoints.length; ) {
      if (this.interrupted) return;

      if (!(await this.checkDoor())) return;

      await this.moveTo({ x: taskPoints[i][0], [yKey]: taskPoints[i][1] });
      i++;

      if (loop && i === taskPoints.length) i = 0;
    }

    if (this.interrupted) return;

    if (rotaryInfo) {
      if (this.addOnInfo.redLight) {
        await deviceMaster.rawSetRedLight(false);
      } else if (this.lowPower > 0) {
        await deviceMaster.rawSetLaser({ on: false, s: 0 });
      }

      await this.moveTo({ [yKey]: rotaryInfo.y });
      await deviceMaster.rawSetRotary(false);
      this.enabledInfo.rotary = false;
    }

    if (this.interrupted) {
      return;
    }

    if (jobOrigin) {
      await this.moveTo({ x: jobOrigin.x, y: jobOrigin.y });
    }
  };

  public startFraming = async (
    type: TFramingType,
    opts: { loop?: boolean; lowPower?: number },
  ): Promise<boolean | undefined> => {
    if (this.isWorking || this.isProcessing) {
      return false;
    }

    this.interrupted = false;
    this.isProcessing = true;
    // Before the preparation below: the checkbox may be changed while it runs (setLoop), and that
    // later choice is the one to start with.
    this.rotaryLoop = opts.loop ?? false;
    this.showMessage(i18n.lang.framing.calculating_task, 0);

    let isEmpty = false;
    let taskCode: null | string | undefined;

    await this.calculateJobOrigin();

    if (this.isPromark && (type === FramingType.Contour || type === FramingType.Hull)) {
      taskCode = await this.generateTaskCode(type);
      isEmpty = !taskCode;
    } else {
      this.taskPoints = await this.generateTaskPoints(type);
      isEmpty = this.taskPoints.length === 0;
    }

    this.closeMessage();
    this.isProcessing = false;

    if (this.interrupted) {
      return false;
    }

    if (this.taskCache[type]?.isOutOfBounds) {
      MessageCaller.openMessage({
        content: i18n.lang.topbar.alerts.object_outside_moving_area,
        duration: 3,
        key: 'out-of-bound',
        level: MessageLevel.WARNING,
      });
    }

    if (isEmpty) {
      MessageCaller.openMessage({
        content: i18n.lang.topbar.alerts.add_content_first,
        duration: 3,
        key: 'no-element-to-frame',
        level: MessageLevel.INFO,
      });

      return false;
    }

    if (this.isGalvo) {
      return await this.startPromarkFraming(type === FramingType.RotateAxis, taskCode ?? undefined, opts.lowPower);
    }

    try {
      this.changeWorkingStatus(true);
      await this.initTask();

      if (this.interrupted) return;

      const { loop = false, lowPower = 0 } = opts;

      await this.setLowPowerValue(lowPower);

      if (this.interrupted) return;

      await this.checkDoor();

      if (this.interrupted) return;

      await this.setupTask();

      if (this.interrupted) return;

      await this.performTask(loop);
    } catch (error) {
      console.error(error);
      alertCaller.popUp({ message: `Failed to start framing: ${error}` });
    } finally {
      await this.endTask();
      this.closeMessage();
      this.changeWorkingStatus(false);
    }
  };

  public stopFraming = async (): Promise<void> => {
    if (this.isProcessing) {
      this.interrupted = true;

      return;
    }

    if (this.isGalvo) {
      await this.stopPromarkFraming();

      return;
    }

    if (!this.isWorking) {
      return;
    }

    this.interrupted = true;
  };

  private showMessage = (message: string, duration?: number): void => {
    MessageCaller.closeMessage(this.messageKey);
    MessageCaller.openMessage({ content: message, duration, key: this.messageKey, level: MessageLevel.LOADING });
  };

  private closeMessage = (): void => {
    MessageCaller.closeMessage(this.messageKey);
  };
}

export default FramingTaskManager;
