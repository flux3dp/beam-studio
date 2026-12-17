import React from 'react';

import { mat4, vec3 } from 'gl-matrix';
import { funnel } from 'remeda';
import { shallow } from 'zustand/shallow';

import alertCaller from '@core/app/actions/alert-caller';
import constant, { legacyBeamSeriesModels, promarkModels } from '@core/app/actions/beambox/constant';
import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import type { PathEngine, PreviewProgress } from '@core/app/actions/beambox/export/parserOperation';
import { waitForPreviewPaint } from '@core/app/actions/beambox/export/preparationScheduler';
import { fitThumbnailToContent } from '@core/app/actions/beambox/export/thumbnailFrame';
import exportFuncs from '@core/app/actions/beambox/export-funcs';
import { dpiTextMap } from '@core/app/actions/beambox/export-funcs-swiftray';
import progressCaller from '@core/app/actions/progress-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import ZoomBlock from '@core/app/components/common/ZoomBlock';
import { getAddOnInfo } from '@core/app/constants/addOn';
import layoutConstants from '@core/app/constants/layout-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import en from '@core/app/lang/en';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { holdPreviewScene, leavePaths } from '@core/app/stores/canvas/previewNavigation';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { acquireCanvasLock, withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import { KerfError } from '@core/app/svgedit/kerf/error';
import workareaManager from '@core/app/svgedit/workarea';
import { createPointerFocusGuard } from '@core/helpers/a11y/pointerFocusGuard';
import { getSpinningAxis } from '@core/helpers/addOn/rotary';
import checkDeviceStatus from '@core/helpers/check-device-status';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import getDevice from '@core/helpers/device/get-device';
import getRotaryRatio from '@core/helpers/device/get-rotary-ratio';
import { notifyPreviewMachineChange } from '@core/helpers/device/previewSelection';
import deviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { snapshotLegacyLayers } from '@core/helpers/fcode/snapshotLegacyLayers';
import i18n from '@core/helpers/i18n';
import getJobOrigin from '@core/helpers/job-origin';
import { DrawCommands, type FrameBuffer } from '@core/helpers/path-preview/draw-commands';
import { GcodePreview } from '@core/helpers/path-preview/draw-commands/GcodePreview';
import units from '@core/helpers/units';
import {
  extractVariableText,
  hasVariableText,
  withVariableTextOnly,
  withVariableTextRemoved,
} from '@core/helpers/variableText';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { clampCameraCenter, getPreviewBed } from './cameraBounds';
import { isFlatVectorJob, paintFlatVectors } from './flatVectors';
import formatPreviewDuration, { formatPreviewClock, splitPreviewDuration } from './formatPreviewDuration';
import { type Destination, savePreviewFile, type Scope, taskFilename, uploadPreviewFile } from './jobOutput';
import { prepareLocalPaths } from './localPathOptions';
import type { PathLegendContent } from './pathLegend';
import styles from './PathPreview.module.scss';
import { getSpeedValueText } from './playbackSpeed';
import PlayControls from './PlayControls';
import { PlayState } from './playState';
import Pointable from './Pointable';
import { type PreparedTask, type TaskInput, unpackTask } from './prepareTask';
import PreviewPreparation, { type Preparation } from './PreviewPreparation';
import ProgressBar from './ProgressBar';
import { getRemainingThumbnailFrame } from './remainingThumbnail';
import { PathWorkerError, runTask } from './runTask';
import { getSendState, isSendEnabled } from './sendState';
import type { SendState } from './sendState';
import SidePanel from './SidePanel';
import { sliceFcode } from './sliceFcode';
import type { FcodeTask } from './sliceFcode';

const TOOLS_PANEL_HEIGHT = 100;
const m4Identity = mat4.create();

const SIM_TIME = 0.1; // sec
const SIM_TIME_MINUTE = units.convertTimeUnit(SIM_TIME, 'm');
const SIM_TIME_MS = units.convertTimeUnit(SIM_TIME, 'ms');
const speedRatio = [0.5, 1, 2, 4, 8, 16, 32, 50, 75, 100];

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');
// the preview drawing is a keyboard stop that a mouse or touch press never leaves focused
const pointerFocusGuard = createPointerFocusGuard();
const zoomBlockEventEmitter = eventEmitterFactory.createEventEmitter('zoom-block');

function dist(x1: number, y1: number, x2: number, y2: number) {
  return Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
}

const defaultWorkspace = {
  cursorPos: [0, 0, 0],
  g0Rate: 7500,
  // mm of preview y per a-slot unit: for fcode the a slot already holds the display offset
  // that maps rotary-space y back to the design y (GcodePreview.setParsedGcode), so 1
  // (the LaserWeb degrees->arc model does not apply)
  rotaryScale: 1,
  showCursor: true,
  showGcode: true,
  showRotary: false,
  showTraversal: true,
  simTime: 0,
};

const dimensions = {
  height: 400,
  width: 400,
};

function calcCamera({ center, eye, fovy, showPerspective, up }: State['camera'], width: number, height: number) {
  const view = mat4.lookAt(mat4.create(), eye, center, up);
  const yBound = vec3.distance(eye, center) * Math.tan(fovy / 2);
  const xBound = yBound * (width / height);
  const scale = height / (2 * yBound);
  const perspective = mat4.create();

  if (showPerspective) {
    mat4.perspective(perspective, fovy, width / height, 0.1, 2000);
  } else {
    mat4.mul(view, mat4.ortho(mat4.create(), -xBound, xBound, -yBound, yBound, 0.1, 2000), view);
  }

  return { perspective, scale, view };
}

type Camera = ReturnType<typeof calcCamera>;

interface CachedDrawing {
  args?: {
    arrayVersion: number;
    g0Rate: number;
    height: number;
    isInverting: boolean;
    perspective: mat4;
    rotaryScale: number;
    showRemaining: boolean;
    showTraversal: boolean;
    simTime: number;
    view: mat4;
    width: number;
  };
  frameBuffer?: FrameBuffer;
}

const drawTaskPreview = (
  taskPreview: GcodePreview,
  cache: CachedDrawing,
  { height, width }: HTMLCanvasElement,
  drawCommands: DrawCommands,
  { g0Rate, rotaryScale, simTime }: State['workspace'],
  { perspective, view }: Camera,
  {
    isInverting = false,
    showRemaining = false,
    showTraversal = false,
  }: {
    isInverting?: boolean;
    showRemaining?: boolean;
    showTraversal?: boolean;
  },
) => {
  const args = {
    arrayVersion: taskPreview.arrayVersion,
    g0Rate,
    height,
    isInverting,
    perspective,
    rotaryScale,
    showRemaining,
    showTraversal,
    simTime,
    view,
    width,
  };

  if (!cache.frameBuffer || !shallow(cache.args, args)) {
    if (!cache.frameBuffer) cache.frameBuffer = drawCommands.createFrameBuffer(width, height);
    else cache.frameBuffer.resize(width, height);

    drawCommands.useFrameBuffer(cache.frameBuffer, () => {
      const { gl } = drawCommands;

      gl.clearColor(1, 1, 1, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      taskPreview.draw(
        drawCommands,
        perspective,
        view,
        g0Rate,
        simTime,
        rotaryScale,
        isInverting,
        showTraversal,
        showRemaining,
      );
    });
    cache.args = args;
  }

  drawCommands.image({
    perspective: m4Identity,
    selected: false,
    texture: cache.frameBuffer.texture,
    transform2d: [2 / width, 0, 0, -2 / height, -1, 1],
    view: m4Identity,
  });
};

// Reuse the renderer’s existing solid-color program and buffer for both the bed and its border.
// Compiling shaders and allocating an untracked buffer on every animation frame exhausts WebGL resources.
class Grid {
  private width = 0;
  private height = 0;
  private bed = new Float32Array();
  private border = new Float32Array();

  draw(
    commands: DrawCommands,
    { perspective, view }: Camera,
    width: number,
    height: number,
    { x, y } = { x: 0, y: 0 },
    isInverting = false,
  ) {
    if (this.width !== width || this.height !== height) {
      this.width = width;
      this.height = height;
      this.bed = new Float32Array([0, 0, 0, width, 0, 0, 0, -height, 0, width, -height, 0]);
      this.border = new Float32Array([0, 0, 0, width, 0, 0, width, -height, 0, 0, -height, 0]);
    }

    const { gl } = commands;
    const options = { count: 4, offset: 0, perspective, scale: [1, 1, 1], translate: [-x, y, 0], view };

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    commands.basic({
      ...options,
      color: isInverting ? [0, 0, 0, 1] : [1, 1, 1, 1],
      position: this.bed,
      primitive: gl.TRIANGLE_STRIP,
    });
    commands.basic({ ...options, color: [0, 0, 0, 1], position: this.border, primitive: gl.LINE_LOOP });
  }
}

interface Props {
  cache?: PathPreviewCache;
  localOnly?: boolean;
  onLocalError?: () => void;
  onPrepareTask?: () => void;
}

interface State {
  camera: {
    center: vec3;
    eye: vec3;
    fovy: number;
    showPerspective: boolean;
    up: vec3;
  };
  height: number; // height of canvas
  isInverting: boolean;
  playState: PlayState;
  preparation: Preparation;
  /** Set while "Send to Machine…" runs: what is being sent, for the hint under the button. */
  sending: null | { as: Scope; destination: Destination; elapsed: string; percent: number };
  speedLevel: number;
  width: number; // width of canvas
  workspace: {
    cursorPos: number[];
    g0Rate: number;
    rotaryScale: number;
    showCursor: boolean;
    showGcode: boolean;
    showRotary: boolean;
    showTraversal: boolean;
    simTime: number;
  };
}

type PreparedPreview = { result: PreparedTask } & (
  | {
      deviceUuid?: string;
      engine?: PathEngine;
      fileTimeCost: number;
      jobOrigin?: { x: number; y: number };
      localOnly: false;
    }
  | { localOnly: true }
);

// Retain the worker's CPU data by reference. The live GcodePreview also holds
// a WebGL context and buffers that must never follow it to another canvas.
export interface PathPreviewCache {
  playback?: {
    prepared: PreparedPreview;
    view: Pick<State, 'camera' | 'isInverting' | 'playState' | 'speedLevel' | 'workspace'>;
  };
}

class PathPreview extends React.Component<Props, State> {
  private cache?: PathPreviewCache;
  private prepared?: PreparedPreview;
  private camera: Camera;
  private canvas: HTMLCanvasElement | null = null;
  private drawCommands: DrawCommands | null = null;
  private flatContext: CanvasRenderingContext2D | null = null;
  private firstVectorFrame = false;
  private flatVertices: Float32Array | null = null;

  // Standalone preview checks its WebGL canvas immediately. The tabbed session
  // already has a 3D renderer, so wait for the task before choosing a second context.
  private get pendingRenderer() {
    return Boolean(this.props.cache && !this.isTaskLoaded);
  }

  private machineHeight = workareaManager.maxY / constant.dpmm;
  private machineWidth = workareaManager.width / constant.dpmm;
  private grid: Grid;
  private fingers: any;
  private pointers: any;
  private position: null | number[] = null;

  private positionA: number = 0;
  private moveStarted: boolean;
  private adjustingCamera: boolean;
  private gcodePreview: GcodePreview;
  private simTimeMax: number;
  private timeDisplayRatio: number;
  private simInterval?: NodeJS.Timeout;
  private drawGcodeState: CachedDrawing = {};
  private previewEngine?: PathEngine;
  private gcodeString: string = '';
  private gcodeSource: Blob | null = null;
  private taskController = new AbortController();
  private unmounted = false;
  private frame?: number;

  private fcodeTask: FcodeTask | null = null;
  // Set once a task has been parsed; until then the side panel shows placeholders instead of NaN.
  private isTaskLoaded: boolean = false;
  // Synchronous guard against a second activation while a send is in progress.
  private isSending: boolean = false;
  // Which path legend entries the parsed task needs (laser on / printing).
  private legendContent: PathLegendContent = { hasLaser: false, hasPrint: false };
  private fastGradientGcodeString?: string;
  private spaceKey: boolean = false;
  private jobOrigin?: { x: number; y: number };
  private resizeHandler: () => void;

  constructor(props: Props) {
    super(props);
    this.grid = new Grid();

    const { machineHeight, machineWidth } = this;
    const camera: State['camera'] = {
      center: [machineWidth / 2, machineHeight / 2, 0],
      eye: [machineWidth / 2, machineHeight / 2, 300],
      fovy: Math.PI / 2.6,
      showPerspective: false,
      up: [0, 1, 0],
    };

    this.camera = calcCamera(camera, dimensions.width, dimensions.height);
    this.pointers = [];
    this.moveStarted = false;
    this.adjustingCamera = false;
    this.gcodePreview = new GcodePreview();
    this.simTimeMax = 1;
    this.timeDisplayRatio = 1;

    this.state = {
      camera,
      height: Math.max(dimensions.height, window.innerHeight - layoutConstants.topBarHeight - TOOLS_PANEL_HEIGHT),
      isInverting: false,
      playState: PlayState.STOP,
      preparation: { stage: 'prepare' },
      sending: null,
      speedLevel: 1,
      width: window.innerWidth - layoutConstants.sidePanelsWidth,
      workspace: defaultWorkspace,
    };

    this.cache = props.cache;

    const saved = this.cache?.playback;

    if (saved && saved.prepared.localOnly === Boolean(props.localOnly)) {
      this.installPreview(saved.prepared);

      const { height, width } = this.state;
      const restoredCamera = this.boundCamera(saved.view.camera, width, height);

      this.state = { ...this.state, ...saved.view, camera: restoredCamera };
      this.camera = calcCamera(restoredCamera, width, height);
      this.updatePosition(saved.view.workspace.simTime);
    }

    this.resizeHandler = funnel(() => this.onContainerResized(), {
      minQuietPeriodMs: 300,
      triggerAt: 'end',
    }).call;
  }

  componentDidMount(): void {
    this.unmounted = false;

    // The toolbar's WebGL check is cached. The actual canvas can still fail to acquire a context.
    if (!this.pendingRenderer && !this.drawCommands && !this.flatContext) {
      this.exitUnavailable(i18n.lang.support.no_webgl);

      return;
    }

    if (!this.isTaskLoaded && typeof Worker !== 'function') {
      this.exitUnavailable(i18n.lang.beambox.preview_modes?.path_error ?? i18n.lang.alert.error);

      return;
    }

    window.addEventListener('keydown', this.windowKeyDown);
    window.addEventListener('keyup', this.windowKeyUp);
    window.addEventListener('resize', this.resizeHandler);

    if (this.isTaskLoaded) {
      if (this.taskController.signal.aborted) this.taskController = new AbortController();

      // A restored tab mounts with a finished task and may get no update.
      if (this.flatContext) this.queueDraw();
    } else {
      this.resetView();
      this.updateTaskCode();
    }

    canvasEventEmitter.on('canvas-change', this.onDeviceChange);
  }

  shouldComponentUpdate(nextProps: Props, nextState: State): boolean {
    const { camera, height, isInverting, playState, sending, speedLevel, width, workspace } = this.state;

    return (
      Boolean(nextProps.onPrepareTask) !== Boolean(this.props.onPrepareTask) ||
      nextState.preparation !== this.state.preparation ||
      nextState.sending !== sending ||
      nextState.width !== width ||
      nextState.height !== height ||
      nextState.workspace.g0Rate !== workspace.g0Rate ||
      nextState.workspace.cursorPos !== workspace.cursorPos ||
      nextState.workspace.simTime !== workspace.simTime ||
      nextState.workspace.showTraversal !== workspace.showTraversal ||
      nextState.camera !== camera ||
      nextState.speedLevel !== speedLevel ||
      nextState.isInverting !== isInverting ||
      nextState.playState !== playState
    );
  }

  componentDidUpdate() {
    this.queueDraw();

    // The shell decides whether Paths is available before unmounting this player.
    // Keep a finished machine job available even if discovery has gone offline.
    if (this.cache && !this.cache.playback && this.prepared?.localOnly === false) this.savePlayback();
  }

  private queueDraw() {
    const { canvas, drawCommands, flatContext } = this;

    if (!this.isTaskLoaded || this.frame !== undefined || this.taskController.signal.aborted) return;

    if (!canvas || (!drawCommands && !flatContext)) {
      this.onContextLost();

      return;
    }

    const draw = () => {
      if (canvas !== this.canvas) return;

      this.frame = undefined;
      try {
        if (flatContext) this.drawVectors(flatContext);
        else if (drawCommands) this.drawFlat(canvas, drawCommands);
      } catch (error) {
        console.error('Path preview render failed', error);
        this.onContextLost();
      }
    };

    // The 3D tab may still be presenting a frame. Paint the small CPU buffer
    // before the loading overlay goes away, even if the next rAF is delayed.
    if (flatContext && this.firstVectorFrame) {
      this.firstVectorFrame = false;
      draw();

      return;
    }

    // Camera updates run in setState callbacks. Coalesce them after this commit.
    this.frame = requestAnimationFrame(draw);
  }

  private savePlayback() {
    if (this.cache && this.prepared && !this.taskController.signal.aborted) {
      const { camera, isInverting, speedLevel, workspace } = this.state;
      const playState = this.state.playState === PlayState.PLAY ? PlayState.PAUSE : this.state.playState;

      this.cache.playback = {
        prepared: this.prepared,
        view: { camera, isInverting, playState, speedLevel, workspace },
      };
    }
  }

  componentWillUnmount() {
    this.savePlayback();
    this.unmounted = true;
    this.taskController.abort();
    clearInterval(this.simInterval);

    this.setCanvas(null);

    window.removeEventListener('keydown', this.windowKeyDown);
    window.removeEventListener('keyup', this.windowKeyUp);
    window.removeEventListener('resize', this.resizeHandler);

    canvasEventEmitter.off('canvas-change', this.onDeviceChange);
  }

  setCameraAttrs = (attrs: Partial<State['camera']>) => {
    const { camera, height, width } = this.state;

    this.setState(
      {
        camera: this.boundCamera({ ...camera, ...attrs }, width, height),
      },
      this.setCamera,
    );
  };

  /**
   * Moves the camera (centre and eye together, zoom untouched) by the least amount that keeps
   * part of the machine bed in the viewport. Every pan, zoom and resize passes through here.
   */
  boundCamera = (camera: State['camera'], width: number, height: number): State['camera'] => {
    const { center, eye, fovy } = camera;
    const distance = vec3.distance(eye, center);
    const scale = height / (2 * distance * Math.tan(fovy / 2));
    const [x, y] = clampCameraCenter({
      bed: getPreviewBed(this.machineWidth, this.machineHeight, this.jobOrigin),
      center: [center[0], center[1]],
      scale,
      viewport: { height, width },
    });
    const dx = x - center[0];
    const dy = y - center[1];

    if (dx === 0 && dy === 0) return camera;

    return {
      ...camera,
      center: [x, y, center[2]],
      eye: [eye[0] + dx, eye[1] + dy, eye[2]],
    };
  };

  setCamera() {
    const { camera, height, width } = this.state;
    const next = calcCamera(camera, width, height);
    const zoomChanged = next.scale !== this.camera.scale;

    if (mat4.exactEquals(this.camera.perspective, next.perspective)) next.perspective = this.camera.perspective;

    if (mat4.exactEquals(this.camera.view, next.view)) next.view = this.camera.view;

    this.camera = next;

    if (zoomChanged) zoomBlockEventEmitter.emit('UPDATE_ZOOM_BLOCK');
  }

  private getGcodeSource = async (signal: AbortSignal, report: PreviewProgress) => {
    let fileTimeCost: number;
    let gcodeBlob: Blob | undefined;
    let useSwiftray: boolean;

    if (hasVariableText({ visibleOnly: true })) {
      const handler = extractVariableText(false);
      const vtTask = handler
        ? await withVariableTextOnly(handler, () => exportFuncs.getGcode(undefined, signal, report))
        : { fileTimeCost: 0, gcodeBlob: undefined, useSwiftray: false };

      if (signal.aborted || (handler && !vtTask.gcodeBlob)) throw new DOMException('Cancelled', 'AbortError');

      const normalTask = await withVariableTextRemoved(() => exportFuncs.getGcode(undefined, signal, report));

      if (!normalTask.gcodeBlob) throw new DOMException('Cancelled', 'AbortError');

      fileTimeCost = vtTask.fileTimeCost + normalTask.fileTimeCost;
      gcodeBlob =
        vtTask.gcodeBlob && normalTask.gcodeBlob
          ? new Blob([vtTask.gcodeBlob, normalTask.gcodeBlob])
          : vtTask.gcodeBlob || normalTask.gcodeBlob;
      useSwiftray = vtTask.useSwiftray || normalTask.useSwiftray;
    } else {
      ({ fileTimeCost, gcodeBlob, useSwiftray } = await exportFuncs.getGcode(undefined, signal, report));
    }

    return { blob: gcodeBlob, fileTimeCost, useSwiftray };
  };

  private cancelPreparation = () => {
    if (this.isTaskLoaded || this.taskController.signal.aborted) return;

    leavePaths(() => {
      this.taskController.abort();
      useCanvasStore.getState().togglePathPreview();
    });
  };

  updateTaskCode = async (): Promise<void> => {
    this.taskController.abort();
    this.taskController = new AbortController();
    this.cache = this.props.cache;
    this.prepared = undefined;

    if (this.cache) this.cache.playback = undefined;

    const { signal } = this.taskController;
    const { model } = workareaManager;

    const report: PreviewProgress = (stage, value) => {
      if (signal.aborted || this.isTaskLoaded) return;

      const percentage =
        value !== undefined && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.floor(value))) : undefined;

      this.setState(({ preparation }) =>
        !preparation.cancelling && preparation.stage === stage && preparation.percentage === percentage
          ? null
          : { preparation: { percentage, stage } },
      );
    };

    if (this.isTaskLoaded) {
      this.fcodeTask = null;
      this.gcodeSource = null;
      this.isTaskLoaded = false;
      this.legendContent = { hasLaser: false, hasPrint: false };
      this.position = null;
      this.positionA = 0;
      clearInterval(this.simInterval);
      this.setState(({ workspace }) => ({ playState: PlayState.STOP, workspace: { ...workspace, simTime: 0 } }));
      this.forceUpdate();
    }

    report('prepare');

    // Task preparation can temporarily replace text and symbols on the live canvas.
    // An estimate works on a copy and can be interrupted by navigation.
    const release = this.props.localOnly ? undefined : acquireCanvasLock();

    try {
      if (this.canvas) {
        await waitForPreviewPaint(signal);

        if (signal.aborted) return;
      }

      if (this.props.localOnly) {
        const { blob, layerEnds } = await prepareLocalPaths(signal, model, report);

        if (signal.aborted) return;

        report('render');

        const result = await runTask({ blob, dpmm: 10, kind: 'simulation', layerEnds }, signal);

        if (signal.aborted) return;

        this.installPreview({ localOnly: true, result });
        this.handleSimTimeChange(this.simTimeMax);

        return;
      }

      const origin =
        useDocumentStore.getState()['enable-job-origin'] && getAddOnInfo(model).jobOrigin
          ? await getJobOrigin()
          : undefined;

      if (signal.aborted) return;

      if (origin?.x !== this.jobOrigin?.x || origin?.y !== this.jobOrigin?.y) {
        this.jobOrigin = origin;
        this.resetView();
      }

      const isPromark = promarkModels.has(model);
      const deviceUuid = TopBarController.getSelectedDevice()?.uuid;
      const restore = holdPreviewScene(() => {
        this.setState(({ preparation }) => ({ preparation: { cancelling: true, stage: preparation.stage } }));
        this.taskController.abort();
      });
      let source;

      try {
        source = isPromark ? await this.getGcodeSource(signal, report) : await exportFuncs.getFcode(signal, report);
      } finally {
        restore(!this.unmounted && this.taskController.signal === signal);
      }

      const blob = 'blob' in source ? source.blob : source.fcodeBlob;

      if (signal.aborted) return;

      if (!blob) {
        useCanvasStore.getState().togglePathPreview();

        return;
      }

      report('render');

      const preferences = useGlobalPreferenceStore.getState();
      const dpmm = (dpiTextMap[preferences.engrave_dpi] || 254) / 25.4;
      let input: TaskInput;

      if ('useSwiftray' in source) {
        input = {
          blob,
          dpmm,
          kind: 'gcode',
          rotaryRatio: getRotaryRatio(getAddOnInfo('fpm1')),
          useSwiftray: source.useSwiftray,
        };
      } else {
        const axis = getSpinningAxis(model, { jobOriginY: origin?.y, reverse: preferences['reverse-engraving'] });

        input = {
          blob,
          dpmm,
          kind: 'fcode',
          legacy: legacyBeamSeriesModels.has(model)
            ? { layers: snapshotLegacyLayers(), seconds: source.fileTimeCost }
            : undefined,
          spinning: axis && {
            axisY: axis.spin / constant.dpmm - (origin?.y ?? 0),
            ratio: axis.ratio,
            v2: constant.fcodeV2Models.has(model),
          },
        };
      }

      const result = await runTask(input, signal);

      if (signal.aborted) return;

      // Remaining-path indices belong to this engine's ordering. Never splice two engines' output.
      const engine = 'useSwiftray' in source ? (source.useSwiftray ? 'swiftray' : 'fluxghost') : source.engine;

      this.installPreview({
        deviceUuid,
        engine,
        fileTimeCost: source.fileTimeCost,
        jobOrigin: origin,
        localOnly: false,
        result,
      });
      this.handleSimTimeChange(this.simTimeMax);
    } catch (error) {
      if (signal.aborted) return;

      if (error instanceof PathWorkerError) {
        this.exitUnavailable(i18n.lang.beambox.preview_modes?.path_error ?? i18n.lang.alert.error);

        return;
      }

      if (error instanceof DOMException && error.name === 'AbortError') {
        if (this.props.localOnly) this.props.onLocalError?.();
        else useCanvasStore.getState().togglePathPreview();

        return;
      }

      if (error instanceof KerfError) {
        if (this.props.localOnly) this.props.onLocalError?.();
        else useCanvasStore.getState().togglePathPreview();

        error.reportOnce((message) => alertCaller.popUpError({ message }));

        return;
      }

      if (this.props.localOnly) {
        // Retry the whole canvas once, only when a task source is already available.
        // A cancelled operation or a failed kerf check must never take this branch.
        if (this.props.onPrepareTask) {
          this.props.onPrepareTask();

          return;
        }

        console.warn('Local vector simulation unavailable', error);
        this.props.onLocalError?.();

        const labels = i18n.lang.beambox.preview_modes ?? en.beambox.preview_modes;

        const unsupported = error instanceof DOMException && error.name === 'NotSupportedError';

        alertCaller.popUpError({
          message: (unsupported ? labels?.local_paths_unsupported : labels?.path_error) ?? i18n.lang.alert.error,
        });

        return;
      }

      console.error('Path preview preparation failed', error);
      useCanvasStore.getState().togglePathPreview();
      alertCaller.popUpError({ message: i18n.lang.beambox.preview_modes?.path_error ?? i18n.lang.alert.error });
    } finally {
      release?.();
    }
  };

  private installPreview(prepared: PreparedPreview) {
    const { gcode, legend, preview, task } = prepared.result;

    this.prepared = prepared;
    this.fcodeTask = !prepared.localOnly && task ? unpackTask(task) : null;
    this.previewEngine = prepared.localOnly === true ? undefined : prepared.engine;
    this.jobOrigin = prepared.localOnly === true ? undefined : prepared.jobOrigin;
    this.gcodeSource = prepared.localOnly ? null : gcode;
    this.gcodeString = '';
    this.fastGradientGcodeString = undefined;
    // Preserve the existing GPU buffer and invalidate the cached frame on every new task.
    Object.assign(this.gcodePreview, preview, { arrayVersion: this.gcodePreview.arrayVersion + 1 });
    this.flatVertices =
      this.props.cache && !promarkModels.has(workareaManager.model) && isFlatVectorJob(preview.array)
        ? preview.array
        : null;
    this.legendContent = legend;
    this.isTaskLoaded = true;
    this.simTimeMax =
      Math.ceil((this.gcodePreview.g1Time + this.gcodePreview.g0Time) / SIM_TIME_MINUTE) * SIM_TIME_MINUTE +
      SIM_TIME_MINUTE / 2;
    this.timeDisplayRatio = prepared.localOnly === true ? 1 : prepared.fileTimeCost / (60 * this.simTimeMax);
  }

  private windowKeyDown = (e: KeyboardEvent) => {
    if (e.key === ' ') {
      this.spaceKey = true;
    }
  };

  private windowKeyUp = (e: KeyboardEvent) => {
    if (e.key === ' ') {
      this.spaceKey = false;
    }
  };

  private drawVectors(ctx: CanvasRenderingContext2D) {
    const { isInverting, workspace } = this.state;

    if (!this.flatVertices) return;

    paintFlatVectors(ctx, this.flatVertices, {
      bed: { height: this.machineHeight, width: this.machineWidth },
      head: this.position,
      invert: isInverting,
      origin: this.jobOrigin,
      scale: this.camera.scale,
      showTraversal: workspace.showTraversal,
      time: workspace.simTime,
      view: this.camera.view,
    });
  }

  private drawFlat = (canvas: HTMLCanvasElement, commands: DrawCommands) => {
    const { isInverting, workspace } = this.state;
    const { gl } = commands;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.94, 0.94, 0.94, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);

    this.grid.draw(commands, this.camera, this.machineWidth, this.machineHeight, this.jobOrigin, isInverting);

    if (!this.isTaskLoaded) return;

    drawTaskPreview(this.gcodePreview, this.drawGcodeState, canvas, commands, workspace, this.camera, {
      isInverting,
      showTraversal: workspace.showTraversal,
    });

    if (this.position) {
      const crossPoints: number[] = [];
      const crossValue = 10 / this.camera.scale;
      // rotary tasks draw content at y + a * rotaryScale (see the gcode shader);
      // place the cross with the same offset so it tracks the displayed path
      const displayY = -this.position[1] + this.positionA * workspace.rotaryScale;

      crossPoints.push(this.position[0] - crossValue, displayY, 0, this.position[0] + crossValue, displayY, 0);
      crossPoints.push(this.position[0], displayY - crossValue, 0, this.position[0], displayY + crossValue, 0);

      const crossPosition = new Float32Array(crossPoints);

      commands.basic({
        color: [0, 0.7, 0, 1],
        count: 4,
        offset: 0,
        perspective: this.camera.perspective,
        position: crossPosition,
        primitive: gl.LINES,
        scale: [1, 1, 1],
        translate: [0, 0, 0],
        view: this.camera.view,
      });
    }
  };

  onContainerResized = () => {
    const { height, width } = this.state;
    const elem = document.getElementById('path-preview-panel') as HTMLElement;

    if (!elem || this.taskController.signal.aborted) return;

    const { offsetHeight, offsetWidth } = elem;

    if (width !== offsetWidth || height !== Math.max(dimensions.height, offsetHeight - TOOLS_PANEL_HEIGHT)) {
      const newHeight = Math.max(dimensions.height, offsetHeight - TOOLS_PANEL_HEIGHT);

      this.setState(
        ({ camera }) => ({
          camera: this.boundCamera(camera, offsetWidth, newHeight),
          height: newHeight,
          width: offsetWidth,
        }),
        this.setCamera,
      );
    }
  };

  resetView = (): void => {
    const { height, width } = this.state;
    const { x: jobOriginX = 0, y: jobOriginY = 0 } = this.jobOrigin || {};
    const { machineHeight, machineWidth } = this;
    // Fit the bed below the floating controls, including when the canvas picker
    // wraps onto a second row. Inner engraving has no preview navigation.
    const navigation = document.getElementById('preview-navigation');
    const inset = navigation ? Math.min(height * 0.35, navigation.offsetTop + navigation.offsetHeight) : 0;
    const scale = Math.min(width / machineWidth, (height - inset) / machineHeight) * 0.95;
    const centerY = -machineHeight / 2 + jobOriginY + inset / (2 * scale);
    const cameraHeight = 300;
    let newFovy = 2 * Math.atan(height / (2 * cameraHeight * scale));

    newFovy = Math.max(0.1, Math.min(Math.PI - 0.1, newFovy));
    this.setCameraAttrs({
      center: [machineWidth / 2 - jobOriginX, centerY, 0],
      eye: [machineWidth / 2 - jobOriginX, centerY, cameraHeight],
      fovy: newFovy,
    });
  };

  private exitUnavailable = (message: string) => {
    if (this.cache) this.cache.playback = undefined;

    this.taskController.abort();
    clearInterval(this.simInterval);
    this.setCanvas(null);

    if (this.props.localOnly) this.props.onLocalError?.();
    else useCanvasStore.getState().togglePathPreview();

    alertCaller.popUpError({ message });
  };

  private onContextLost = () => {
    this.exitUnavailable(i18n.lang.support.no_webgl);
  };

  setCanvas = (canvas: HTMLCanvasElement | null): void => {
    if (this.canvas === canvas) return;

    if (this.frame !== undefined) cancelAnimationFrame(this.frame);

    this.frame = undefined;
    this.canvas?.removeEventListener('webglcontextlost', this.onContextLost);
    this.drawCommands?.destroy();
    this.drawCommands = null;
    this.flatContext = null;
    this.drawGcodeState = {};
    this.canvas = canvas;

    if (!canvas || this.pendingRenderer) return;

    try {
      if (this.flatVertices) {
        this.flatContext = canvas.getContext('2d', { alpha: false, willReadFrequently: true });

        if (this.flatContext) {
          this.firstVectorFrame = true;

          return;
        }
      }

      const gl = canvas.getContext('webgl', {
        alpha: true,
        depth: true,
        preserveDrawingBuffer: true,
      });

      if (!gl) return;

      canvas.addEventListener('webglcontextlost', this.onContextLost);
      this.drawCommands = new DrawCommands(gl);

      // Painting a hidden WebGL grid forces a GPU sync on the first loading frame.
      if (this.isTaskLoaded && (!this.props.cache || this.cache?.playback)) this.drawFlat(canvas, this.drawCommands);
    } catch (error) {
      console.error('Path preview initialization failed', error);
      this.setCanvas(null);
    }
  };

  private handleSpeedLevelChange = (speedLevel: number) => {
    this.setState({ speedLevel });
  };

  onDeviceChange = (): void => {
    if (!this.canvas) return;

    const workarea: WorkAreaModel = workareaManager.model;
    const { height, width } = getWorkarea(workarea);

    this.machineWidth = width;
    this.machineHeight = height;
    this.resetView();

    if (promarkModels.has(workarea)) {
      this.setState(({ workspace }) => ({ workspace: { ...workspace, g0Rate: 240000 } }));
    } else {
      this.setState(({ workspace }) => ({
        workspace: { ...workspace, g0Rate: defaultWorkspace.g0Rate },
      }));
    }

    leavePaths(this.updateTaskCode);
  };

  onPointerCancel = (e: { pointerId: any; preventDefault: () => void }) => {
    e.preventDefault();
    this.pointers = this.pointers.filter((x: { pointerId: any }) => x.pointerId !== e.pointerId);
    this.fingers = null;
  };

  onPointerUp = (e: { pointerId: any; pointerType: any; preventDefault: () => void }) => {
    e.preventDefault();

    if (!this.pointers.length || e.pointerType !== this.pointers[0].pointerType) {
      return;
    }

    this.pointers = this.pointers.filter((x: { pointerId: any }) => x.pointerId !== e.pointerId);
    this.fingers = null;
  };

  onPointerDown = (e: {
    button: number;
    pageX: number;
    pageY: number;
    pointerId: any;
    pointerType: string;
    preventDefault: () => void;
    target: { setPointerCapture: (arg0: any) => void };
  }) => {
    e.preventDefault();
    e.target.setPointerCapture(e.pointerId);

    const pathPreviewPanelElem = document.getElementById('path-preview-panel') as HTMLElement;
    const p = { left: pathPreviewPanelElem.offsetLeft, top: pathPreviewPanelElem.offsetTop };

    if (this.pointers.length && e.pointerType !== this.pointers[0].pointerType) {
      this.pointers = [];
    }

    if (e.pointerType === 'mouse') {
      this.pointers = [
        {
          button: e.button,
          origPageX: e.pageX - p.left,
          origPageY: e.pageY - p.top,
          pageX: e.pageX - p.left,
          pageY: e.pageY - p.top,
          pointerId: e.pointerId,
          pointerType: e.pointerType,
        },
      ];
      this.fingers = null;
      this.adjustingCamera = true;

      return;
    }

    // Does not enable left key dragging when space is not pressed
    if (e.pointerType !== 'touch' && e.button === 0 && !this.spaceKey) {
      return;
    }

    this.pointers.push({
      button: e.button,
      origPageX: e.pageX - p.left,
      origPageY: e.pageY - p.top,
      pageX: e.pageX - p.left,
      pageY: e.pageY - p.top,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
    });
    this.moveStarted = false;
    this.fingers = null;
    this.adjustingCamera = true;
  };

  onPointerMove = (e: {
    pageX: number;
    pageY: number;
    pointerId: any;
    pointerType: string;
    preventDefault: () => void;
  }) => {
    const p = {
      left: document.getElementById('path-preview-panel')!.offsetLeft,
      top: document.getElementById('path-preview-panel')!.offsetTop,
    };

    e.preventDefault();

    const pointer = this.pointers.find((x: { pointerId: any }) => x.pointerId === e.pointerId);

    if (!pointer) {
      return;
    }

    const dx = e.pageX - p.left - pointer.pageX;
    const dy = pointer.pageY - e.pageY + p.top;

    if (this.adjustingCamera) {
      pointer.pageX = e.pageX - p.left;
      pointer.pageY = e.pageY - p.top;

      if (e.pointerType === 'mouse') {
        this.pan(dx, dy);
      } else if (e.pointerType === 'touch') {
        if (Math.abs(dx) >= 10 || Math.abs(dy) >= 10) {
          this.moveStarted = true;
        }

        if (!this.moveStarted) {
          return;
        }

        if (this.pointers.length === 1) {
          this.pan(dx, dy);
        } else if (this.pointers.length >= 2) {
          const centerX =
            this.pointers.reduce((acc: any, o: { pageX: any }) => acc + o.pageX, 0) / this.pointers.length;
          const centerY =
            this.pointers.reduce((acc: any, o: { pageY: any }) => acc + o.pageY, 0) / this.pointers.length;
          const distance = dist(
            this.pointers[0].pageX,
            this.pointers[0].pageY,
            this.pointers[1].pageX,
            this.pointers[1].pageY,
          );

          if (this.fingers && this.fingers.num === this.pointers.length) {
            if (this.pointers.length >= 2) {
              const d = distance - this.fingers.distance;
              const origCenterX =
                this.pointers.reduce((acc: any, o: { origPageX: any }) => acc + o.origPageX, 0) / this.pointers.length;
              const origCenterY =
                this.pointers.reduce((acc: any, o: { origPageY: any }) => acc + o.origPageY, 0) / this.pointers.length;

              this.zoom(origCenterX, origCenterY, Math.exp(-d / 200), dx, dy);
            }
          }

          this.fingers = {
            centerX,
            centerY,
            distance,
            num: this.pointers.length,
          };
        }
      }
    }
  };

  wheel = (e: { ctrlKey: any; deltaX: number; deltaY: number; pageX: number; pageY: number }) => {
    const p = {
      left: document.getElementById('path-preview-panel')!.offsetLeft,
      top: document.getElementById('path-preview-panel')!.offsetTop,
    };
    const mouseInputDevice = useGlobalPreferenceStore.getState()['mouse_input_device'];
    const isTouchpad = mouseInputDevice === 'TOUCHPAD';

    if (isTouchpad) {
      if (e.ctrlKey) {
        this.zoom(e.pageX - p.left, e.pageY - p.top, Math.exp(e.deltaY / 200));
      } else {
        this.pan(-e.deltaX, e.deltaY);
      }
    } else {
      this.zoom(e.pageX - p.left, e.pageY - p.top, Math.exp(e.deltaY / 400));
    }
  };

  transferTime = (time: number, spliter: ':' | 'unit' = 'unit'): string => {
    if (spliter === 'unit') {
      return formatPreviewDuration(time * this.timeDisplayRatio);
    }

    return formatPreviewClock(time * this.timeDisplayRatio * 60);
  };

  private setScale = (scale: number) => {
    if (!this.canvas) {
      return;
    }

    const { camera } = this.state;
    const r = this.canvas.getBoundingClientRect();
    const cameraHeight = vec3.distance(camera.eye, camera.center);
    let newFovy = 2 * Math.atan(r.height / (2 * cameraHeight * scale));

    newFovy = Math.max(0.1, Math.min(Math.PI - 0.1, newFovy));

    this.setCameraAttrs({
      center: camera.center,
      eye: camera.eye,
      fovy: newFovy,
    });
  };

  private playerIntervalHandler = () => {
    const { speedLevel, workspace } = this.state;

    const next = Math.min(this.simTimeMax, workspace.simTime + SIM_TIME_MINUTE * speedRatio[speedLevel]);

    this.handleSimTimeChange(next);

    if (next >= this.simTimeMax) {
      clearInterval(this.simInterval);
      this.simInterval = undefined;
      this.setState({ playState: PlayState.STOP });
    }
  };

  private handlePlay = () => {
    clearInterval(this.simInterval);

    const { workspace } = this.state;

    if (workspace.simTime >= this.simTimeMax) {
      this.handleSimTimeChange(0);
    }

    this.simInterval = setInterval(this.playerIntervalHandler, SIM_TIME_MS);
    this.setState({ playState: PlayState.PLAY });
  };

  private handleStop = () => {
    if (this.simInterval) {
      clearInterval(this.simInterval);
    }

    this.setState({ playState: PlayState.STOP });
    this.handleSimTimeChange(0);
  };

  private handlePause = () => {
    if (this.simInterval) {
      clearInterval(this.simInterval);
    }

    this.setState({ playState: PlayState.PAUSE });
  };

  private updatePosition(value: number) {
    const simTimeInfo = this.gcodePreview.getSimTimeInfo(value);

    // A real segment can cross either axis, including the job origin.
    this.position = simTimeInfo.index < 0 ? null : simTimeInfo.position;
    this.positionA = simTimeInfo.a ?? 0;
  }

  private handleSimTimeChange = (value: number) => {
    this.updatePosition(value);
    this.setState(({ workspace }) => ({ workspace: { ...workspace, simTime: value } }));
  };

  private renderPlayButtons = () => {
    const { playState } = this.state;

    return (
      <PlayControls
        onPause={this.handlePause}
        onPlay={this.handlePlay}
        onStop={this.handleStop}
        playState={playState}
      />
    );
  };

  private renderPosition = () => {
    if (!this.position) {
      return '0, 0 mm';
    }

    return `${Math.round(this.position[0])}, ${Math.round(this.position[1])} mm`;
  };

  private renderSize = () => {
    const { array, maxX, maxY, minX, minY } = this.gcodePreview;

    // A single waypoint has no segments or bounds. Never display bounds left over from the previous task.
    if (array === null || ![maxX, maxY, minX, minY].every(Number.isFinite) || maxX < minX || maxY < minY) {
      return '0 x 0 mm';
    }

    // A ceiling can hide sub-millimeter changes from kerf compensation in local simulation.
    const dimension = (mm: number) => (this.props.localOnly ? Number(mm.toFixed(3)) : Math.ceil(mm));

    return `${dimension(maxX - minX)} x ${dimension(maxY - minY)} mm`;
  };

  private renderSpeed = () => {
    const { speedLevel } = this.state;

    return `x ${speedRatio[speedLevel]}`;
  };

  private searchParams = (gcodeList: string[], target: number) => {
    const enableAutofocus = useDocumentStore.getState()['enable-autofocus'];
    let U = -1;
    let F = -1;
    let Z = -1;
    let laserDetected = false;
    let isEngraving = false;

    for (let i = target; i >= 0; i -= 1) {
      if (U < 0) {
        const match = gcodeList[i].match(/G1 U([-0-9.]*)/);

        if (match && match[1]) {
          U = Number.parseInt(match[1], 10);
        }
      }

      if (F < 0) {
        const match = gcodeList[i].match(/G1 F([-0-9.]*)/);

        if (match && match[1]) {
          F = Number.parseInt(match[1], 10);
        }
      }

      if (!laserDetected) {
        if (gcodeList[i].includes('G1S0')) {
          isEngraving = false;
          laserDetected = true;
        } else if (gcodeList[i].includes('G1V0')) {
          isEngraving = true;
          laserDetected = true;
        }
      }

      if (enableAutofocus && Z < 0 && gcodeList[i].includes('Z')) {
        const res = gcodeList[i].match(/Z([-0-9.]*)/);

        if (res && res[1]) {
          Z = Number.parseInt(res[1], 10);
        }
      }

      if (F > 0 && U > 0 && laserDetected && (!enableAutofocus || (enableAutofocus && Z > -1))) {
        break;
      }
    }

    if (!(F > 0 && U >= 0) || (enableAutofocus && !(Z >= 0))) {
      throw new Error('Missing GCode restart parameters');
    }

    return {
      F,
      isEngraving,
      U,
      Z,
    };
  };

  private currentSendState = (): SendState => {
    const { playState, sending, workspace } = this.state;

    const state = getSendState({
      endMargin: SIM_TIME_MINUTE / 2,
      hasPath: this.gcodePreview.g0Time + this.gcodePreview.g1Time > 0,
      isLoaded: this.isTaskLoaded,
      isSending: sending !== null,
      playState,
      simTime: workspace.simTime,
      simTimeMax: this.simTimeMax,
    });

    if (state === 'from' && this.gcodePreview.getSimTimeInfo(workspace.simTime).index < 0) return 'end';

    return state;
  };

  private currentPercent = () => {
    const { simTime } = this.state.workspace;

    if (simTime >= this.simTimeMax) return 100;

    const percent = (100 * simTime) / this.simTimeMax;

    // At exactly zero Start dispatches the whole job. Preserve sub-percent
    // offsets so that an interior restart never carries that same label.
    return percent < 1 ? percent : Math.min(99, Math.floor(percent));
  };

  private handleStartHere = () => this.handleOutput('start', this.currentSendState() === 'from' ? 'from' : 'whole');

  private uploadToQueue = async (scope: 'all' | 'current'): Promise<void> => {
    const { signal } = this.taskController;

    if (this.prepared?.localOnly !== false || !isSendEnabled(this.currentSendState()) || this.isSending) return;

    const { deviceUuid } = this.prepared;
    const { uploadCanvases } = await import('@core/app/actions/beambox/export/productionQueue/uploadCanvases');

    if (!signal.aborted) await uploadCanvases(signal, deviceUuid, scope);
  };

  private handleOutput = async (destination: Destination, scope: Scope): Promise<void> => {
    const state = this.currentSendState();
    const { signal } = this.taskController;

    if (
      this.props.localOnly ||
      !isSendEnabled(state) ||
      signal.aborted ||
      this.isSending ||
      usePreparingJob.getState()
    ) {
      return;
    }

    if (scope === 'from' && state !== 'from') return;

    const { workspace } = this.state;
    const elapsed = this.transferTime(workspace.simTime, ':');
    const fullStart = destination === 'start' && scope === 'whole';

    this.isSending = true;
    this.setState({ sending: { as: scope, destination, elapsed, percent: this.currentPercent() } });

    if (!fullStart) usePreparingJob.setState(true);

    try {
      await withCanvasLocked(async () => {
        if (fullStart) {
          // Exactly the same preflight, device preparation and dashboard confirmation as the toolbar.
          const { handleExportClick } = await import('@core/app/actions/beambox/export/GoButton/handleExportClick');

          if (!signal.aborted) await handleExportClick(i18n.lang)(false, signal);

          return;
        }

        const device = destination === 'export' ? undefined : await this.selectOutputDevice(signal);

        if (signal.aborted || (!device && destination !== 'export')) return;

        const fileName = taskFilename(scope === 'from' ? elapsed : undefined);
        const control = deviceMaster.currentDevice?.control;
        const stillConnected = () => {
          const connection = deviceMaster.currentDevice;

          return !signal.aborted && control && connection?.control === control && connection.info.uuid === device?.uuid;
        };
        const deliver = async (blob: Blob, taskTime: number, thumbnail?: Blob) => {
          if (signal.aborted) return;

          if (!blob.size) throw new Error('Empty task file');

          if (destination === 'export') {
            await savePreviewFile(blob, fileName);
          } else if (device && destination === 'upload') {
            if (!stillConnected()) throw new Error('Machine changed');

            await uploadPreviewFile(blob, fileName, device, signal);
          } else if (device && thumbnail) {
            if (!stillConnected()) throw new Error('Machine changed');

            const report = await deviceMaster.getReport();

            if (!report || !stillConnected()) throw new Error('Machine changed');

            const current = { ...device, ...report };

            if (!(await checkDeviceStatus(current)) || !stillConnected()) return;

            const thumbnailUrl = URL.createObjectURL(thumbnail);

            try {
              await exportFuncs.openTaskInDeviceMonitor(
                current,
                { blob, taskTime, thumbnailUrl },
                { jobKind: 'remaining-path' },
              );
            } catch (error) {
              URL.revokeObjectURL(thumbnailUrl);
              throw error;
            }
          }
        };

        if (scope === 'from') {
          await this.sendRemainder(workspace, deliver, signal);
        } else if (this.fcodeTask) {
          await deliver(new Blob([this.fcodeTask.buffer], { type: 'application/fcode' }), 0);
        } else {
          const { fcodeBlob } = await exportFuncs.getFcode(signal);

          if (!signal.aborted && fcodeBlob) await deliver(fcodeBlob, 0);
        }
      });
    } catch (error) {
      if (!signal.aborted) {
        console.error(error);
        alertCaller.popUpError({ message: i18n.lang.message.task_open_failed });
      }
    } finally {
      if (!fullStart) usePreparingJob.setState(false);

      this.isSending = false;

      if (!this.unmounted) this.setState({ sending: null });
    }
  };

  private selectOutputDevice = async (signal: AbortSignal): Promise<IDeviceInfo | undefined> => {
    const { device } = await getDevice();

    if (signal.aborted || !device) return;

    // A failed reconnect can select a different machine, including automatically.
    // Its settings may differ even for the same model. Rebuild before another output attempt.
    if (this.prepared?.localOnly !== false || this.prepared.deviceUuid !== device.uuid) {
      notifyPreviewMachineChange();

      return;
    }

    if (!(await checkBlockedSerial(device.serial)) || signal.aborted) return;

    const { checkExportBlockers } = await import('@core/app/actions/beambox/export/GoButton/checkExportBlockers');

    if (signal.aborted || !(await checkExportBlockers(device, i18n.lang)) || signal.aborted) return;

    return device;
  };

  private sendRemainder = async (
    workspace: State['workspace'],
    deliver: (blob: Blob, time: number, thumbnail: Blob) => Promise<void>,
    signal: AbortSignal,
  ): Promise<void> => {
    const documentState = useDocumentStore.getState();
    const generateTaskThumbnail = async () => {
      const canvas = document.createElement('canvas');
      const { machineHeight, machineWidth } = this;

      const scope = useGlobalPreferenceStore.getState()['task-thumbnail-scope'];
      const frame = fitThumbnailToContent(scope, !!this.jobOrigin)
        ? getRemainingThumbnailFrame(this.gcodePreview.array, workspace.simTime, workspace.rotaryScale)
        : null;

      canvas.width = frame?.pixelWidth ?? machineWidth;
      canvas.height = frame?.pixelHeight ?? machineHeight;

      const gl = canvas.getContext('webgl', {
        alpha: true,
        depth: true,
        preserveDrawingBuffer: true,
      });

      if (!gl) throw new Error('WebGL unavailable for thumbnail');

      const drawCommands = new DrawCommands(gl);

      try {
        const cameraHeight = 300;
        const fovy = 2 * Math.atan((frame?.height ?? canvas.height) / (2 * cameraHeight));
        const { x, y } = this.jobOrigin ?? { x: 0, y: 0 };
        const centerX = frame ? frame.x + frame.width / 2 : machineWidth / 2 - x;
        const centerY = frame ? frame.y + frame.height / 2 : -machineHeight / 2 + y;
        const camera = calcCamera(
          {
            center: [centerX, centerY, 0],
            eye: [centerX, centerY, cameraHeight],
            fovy,
            showPerspective: false,
            up: [0, 1, 0],
          },
          canvas.width,
          canvas.height,
        );

        gl.viewport(0, 0, canvas.width, canvas.height);

        const background = frame ? 1 : 0.94;

        gl.clearColor(background, background, background, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.BLEND);

        if (!frame) this.grid.draw(drawCommands, camera, machineWidth, machineHeight, this.jobOrigin);

        drawTaskPreview(this.gcodePreview, {}, canvas, drawCommands, workspace, camera, {
          showRemaining: true,
        });

        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));

        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

        if (!blob) throw new Error('Thumbnail encoding failed');

        return { base64: canvas.toDataURL(), blob };
      } finally {
        drawCommands.destroy();
      }
    };
    let thumbnail: string;
    let thumbnailBlob: Blob;

    try {
      ({ base64: thumbnail, blob: thumbnailBlob } = await generateTaskThumbnail());
    } catch (error) {
      if (signal.aborted) return;

      console.error(error);
      alertCaller.popUpError({ message: i18n.lang.beambox.path_preview.prepare_from_here_failed });

      return;
    }

    if (signal.aborted) return;

    const convertAndDeliver = async (gcode: string) => {
      if (signal.aborted) return;

      const gcodeToFcodeRes = await exportFuncs.gcodeToFcode(gcode, thumbnail);

      if (signal.aborted) return;

      if (!gcodeToFcodeRes) {
        alertCaller.popUpError({ message: i18n.lang.beambox.path_preview.prepare_from_here_failed });

        return;
      }

      const { fcodeBlob, fileTimeCost } = gcodeToFcodeRes;

      await deliver(fcodeBlob, fileTimeCost, thumbnailBlob);
    };

    let modifiedGcodeList = Array<string>();

    if (workspace.simTime > 0 && workspace.simTime < this.simTimeMax - SIM_TIME_MINUTE / 2) {
      const closeSendProgress = () => progressCaller.popById('path-preview');

      signal.addEventListener('abort', closeSendProgress, { once: true });
      progressCaller.openNonstopProgress({
        caption: i18n.lang.beambox.popup.progress.calculating,
        id: 'path-preview',
      });
      try {
        const simTimeInfo = this.gcodePreview.getSimTimeInfo(Number(workspace.simTime));

        if (simTimeInfo.index < 0) throw new Error('Missing remaining segment');

        // Preview came from fcode: slice the cached binary directly, no gcode round-trips.
        if (this.fcodeTask) {
          const remainingTime = Math.max(0, (this.simTimeMax - workspace.simTime) * 60 * this.timeDisplayRatio);
          // thumbnail is a png data url of the remaining path; embed it so the
          // machine shows the sliced task, not the original full task
          const previewPng = Uint8Array.from(atob(thumbnail.split(',')[1]), (c) => c.charCodeAt(0));
          const slicedBlob = sliceFcode(this.fcodeTask, simTimeInfo, { previewPng, timeCost: remainingTime });

          if (slicedBlob) {
            await deliver(slicedBlob, remainingTime, thumbnailBlob);

            return;
          }
          // fall through to the gcode-text flow if slicing failed
        }

        if (this.gcodeSource && !this.gcodeString) {
          const text = await this.gcodeSource.text();

          if (signal.aborted) return;

          this.gcodeString = text;
        }

        if (!this.gcodeString) {
          // FCode slicing failed: request the GCode fallback only now.
          const { gcodeBlob, useSwiftray } = await exportFuncs.getGcode(this.previewEngine, signal);

          if (signal.aborted) return;

          if (!gcodeBlob) return;

          const text = await gcodeBlob.text();

          if (signal.aborted) return;

          if (useSwiftray) {
            this.gcodeString = text;
          } else {
            const result = text.split('\n');

            result.splice(5, 0, 'G1 X0 Y0');
            this.gcodeString = result.join('\n');
          }
        }

        const gcodeList = this.gcodeString.split('\n');
        let target = -1;
        let count = -2;

        for (let i = 0; i < gcodeList.length; i += 1) {
          if (gcodeList[i].includes('G1')) {
            count += 1;
          }

          if (count === simTimeInfo.index) {
            target = i;
            break;
          }
        }

        if (target < 0) throw new Error('Missing GCode target');

        const preparation: string[] = [];

        for (let i = 0; i < gcodeList.length; i += 1) {
          preparation.push(gcodeList[i]);

          if (gcodeList[i].includes('F7500')) {
            break;
          }
        }

        if (!preparation.at(-1)?.includes('F7500') || preparation.length > target) {
          throw new Error('Missing GCode preparation boundary');
        }

        if (useGlobalPreferenceStore.getState()['fast_gradient']) {
          if (!this.fastGradientGcodeString) {
            const fastGradientGcodeBlob = await exportFuncs.getFastGradientGcode(this.previewEngine, signal);

            if (signal.aborted) return;

            if (!fastGradientGcodeBlob) return;

            const text = await fastGradientGcodeBlob.text();

            if (signal.aborted) return;

            this.fastGradientGcodeString = text;
          }

          let resolution = 0;
          let prefix;
          const fastGradientGcodeList = this.fastGradientGcodeString.split('\n');
          let isFastGradientEngraving = false;
          let targetY;

          // check if is fast gradient engraving and get target Y
          for (let i = Math.min(target + 1, gcodeList.length - 1); i > 0; i -= 1) {
            const matchX = gcodeList[i].match(/X(-?[0-9.]*)/);
            const matchY = gcodeList[i].match(/Y(-?[0-9.]*)/);
            const x = matchX ? matchX[1] : '';
            const y = matchY ? matchY[1] : '';

            if ((x && !y) || (!x && y)) {
              isFastGradientEngraving = true;
            }

            if (x && y && !isFastGradientEngraving) {
              break;
            }

            if (isFastGradientEngraving && y) {
              targetY = Number(y);
              break;
            }
          }

          if (isFastGradientEngraving) {
            // get resolution and prefix gcode
            let yFound = false;
            let cacheIndex = -1;
            let startX = -1;
            let startBytesIndex = -1;
            let engravingLineCount = 0;
            let resolutionLine = '';

            for (let i = 0; i < fastGradientGcodeList.length - 2; i += 1) {
              if (fastGradientGcodeList[i].includes('F16 1')) {
                const res = fastGradientGcodeList[i].match(/F16 1 ([H|M|L])/);

                if (!res) throw new Error('Missing raster resolution');

                switch (res[1]) {
                  case 'H':
                    resolution = 0.05;
                    break;
                  case 'M':
                    resolution = 0.1;
                    break;
                  case 'L':
                    resolution = 0.2;
                    break;
                  default:
                    break;
                }

                resolutionLine = fastGradientGcodeList[i];
              } else if (!prefix && fastGradientGcodeList[i].includes('G1 F')) {
                prefix = fastGradientGcodeList.slice(0, i + 1);
              }

              if (
                !yFound &&
                fastGradientGcodeList[i].includes('Y') &&
                (fastGradientGcodeList[i + 1]?.indexOf('F16 2') > -1 ||
                  fastGradientGcodeList[i + 2]?.indexOf('F16 2') > -1)
              ) {
                const matchY = fastGradientGcodeList[i].match(/Y([0-9.]*)/);
                const y = matchY ? Number(matchY[1]) : null;

                if (y === targetY) {
                  const matchX = fastGradientGcodeList[i].match(/X([0-9.]*)/);

                  if (!matchX) throw new Error('Missing raster start');

                  const x = Number(matchX[1]);

                  cacheIndex = i;
                  startX = x;
                }

                i += 1;
                continue;
              }

              if (cacheIndex > -1) {
                if (fastGradientGcodeList[i].includes('F16 3')) {
                  if (startBytesIndex < 0) {
                    startBytesIndex = i;
                  }

                  engravingLineCount += 1;
                }

                if (fastGradientGcodeList[i].includes('F16 4')) {
                  const distBytesCalculation = Math.abs((simTimeInfo.position[0] - startX) / (32 * resolution));
                  const paddingEmptyBytes = Math.floor(distBytesCalculation);

                  if (engravingLineCount > distBytesCalculation) {
                    if (!prefix) throw new Error('Missing raster prefix');

                    modifiedGcodeList = prefix;

                    const { F, U, Z } = this.searchParams(fastGradientGcodeList, cacheIndex);

                    if (documentState['enable-autofocus'] && Z > -1) {
                      modifiedGcodeList.push('G1 Z-1.0000');
                      modifiedGcodeList.push(`G1 Z${Z}`);
                    }

                    modifiedGcodeList.push(`G1 U${U}`);
                    modifiedGcodeList.push(`G1 F${F}`);

                    if (modifiedGcodeList.lastIndexOf('F16 5') > modifiedGcodeList.lastIndexOf(resolutionLine)) {
                      modifiedGcodeList.push(resolutionLine);
                    }

                    for (let j = cacheIndex; j < startBytesIndex; j += 1) {
                      modifiedGcodeList.push(fastGradientGcodeList[j]);
                    }

                    for (let j = 0; j < paddingEmptyBytes; j += 1) {
                      modifiedGcodeList.push('F16 3 0');
                    }

                    const fixedIndex = startBytesIndex + paddingEmptyBytes;
                    const matchByteInfo = fastGradientGcodeList[fixedIndex].match(/F16 3 ([-0-9]*)/);

                    if (!matchByteInfo) throw new Error('Missing raster data');

                    const bytesInfo = Number.parseInt(matchByteInfo[1], 10);
                    const smallDist = Math.floor((distBytesCalculation - Math.floor(distBytesCalculation)) * 32);
                    let bitwiseOperand = '';

                    for (let d = 0; d < 32; d += 1) {
                      if (d < smallDist) {
                        bitwiseOperand += '0';
                      } else {
                        bitwiseOperand += '1';
                      }
                    }

                    modifiedGcodeList.push(`F16 3 ${bytesInfo & (bitwiseOperand as any)}`);
                    modifiedGcodeList = modifiedGcodeList.concat(fastGradientGcodeList.slice(fixedIndex + 1));

                    await convertAndDeliver(modifiedGcodeList.join('\n'));

                    return;
                  } else {
                    yFound = false;
                    cacheIndex = -1;
                    startX = -1;
                    startBytesIndex = -1;
                    engravingLineCount = 0;
                    resolutionLine = '';
                  }
                }
              }
            }
            throw new Error('Missing raster target');
          } else {
            target = -1;
            for (let i = 0; i < fastGradientGcodeList.length - 1; i += 1) {
              if (
                fastGradientGcodeList[i].includes('G1') &&
                fastGradientGcodeList[i].includes('X') &&
                fastGradientGcodeList[i].includes('Y')
              ) {
                const matchX = fastGradientGcodeList[i].match(/X([0-9.]*)/);
                const matchY = fastGradientGcodeList[i].match(/Y([0-9.]*)/);

                if (matchX && matchY) {
                  const x = Number(matchX[1]);
                  const y = Number(matchY[1]);

                  if (Math.abs(x - simTimeInfo.next[0]) < 0.001 && Math.abs(y + simTimeInfo.next[1]) < 0.001) {
                    target = i;
                    break;
                  }
                }
              }
            }

            if (target < 0) throw new Error('Missing fast gradient target');

            const { F, isEngraving, U, Z } = this.searchParams(fastGradientGcodeList, target);

            if (documentState['enable-autofocus'] && Z > 0) {
              preparation.push('G1 Z-1.0000');
              preparation.push(`G1 Z${Z}`);
            }

            preparation.push(`G1 U${U}`);
            preparation.push(`G1 X${simTimeInfo.position[0].toFixed(4)} Y${simTimeInfo.position[1].toFixed(4)}`);
            preparation.push(`G1 F${F}`);
            preparation.push(`G1${isEngraving ? 'V' : 'S'}0`);

            modifiedGcodeList = preparation.concat(fastGradientGcodeList.slice(target));

            await convertAndDeliver(modifiedGcodeList.join('\n'));
          }
        } else {
          const { F, isEngraving, U, Z } = this.searchParams(gcodeList, target);

          if (documentState['enable-autofocus']) {
            preparation.push('G1 Z-1.0000');
            preparation.push(`G1 Z${Z}`);
          }

          preparation.push(`G1 U${U}`);
          preparation.push(`G1 X${simTimeInfo.position[0].toFixed(4)} Y${simTimeInfo.position[1].toFixed(4)}`);
          preparation.push(`G1 F${F}`);
          preparation.push(`G1${isEngraving ? 'V' : 'S'}0`);

          modifiedGcodeList = preparation.concat(gcodeList.slice(target));
          await convertAndDeliver(modifiedGcodeList.join('\n'));
        }
      } catch (error) {
        if (signal.aborted) return;

        console.error(error);
        alertCaller.popUpError({ message: i18n.lang.beambox.path_preview.prepare_from_here_failed });
      } finally {
        signal.removeEventListener('abort', closeSendProgress);

        if (!signal.aborted) closeSendProgress();
      }
    }
  };

  private toggleIsInverting = () => {
    const { isInverting } = this.state;

    this.setState({ isInverting: !isInverting });
  };

  private toggleTraversalMoves = () => {
    const { workspace } = this.state;

    this.setState({ workspace: { ...workspace, showTraversal: !workspace.showTraversal } });
  };

  zoom(pageX: number, pageY: number, amount: number, panX = 0, panY = 0): void {
    if (!this.canvas) {
      return;
    }

    const r = this.canvas.getBoundingClientRect();
    const { camera } = this.state;
    const newFovy = Math.max(0.1, Math.min(Math.PI - 0.1, camera.fovy * amount));
    const oldScale = (vec3.distance(camera.eye, camera.center) * Math.tan(camera.fovy / 2)) / (r.height / 2);
    const newScale = (vec3.distance(camera.eye, camera.center) * Math.tan(newFovy / 2)) / (r.height / 2);
    const dx = Math.round(pageX - (r.left + r.right) / 2) * (newScale - oldScale);
    const dy = Math.round(-pageY + (r.top + r.bottom) / 2) * (newScale - oldScale);
    const scaledPanX = panX * newScale;
    const scaledPanY = panY * newScale;
    const adjX = vec3.scale(
      [0, 0, 0],
      vec3.cross([0, 0, 0], vec3.normalize([0, 0, 0], vec3.sub([0, 0, 0], camera.center, camera.eye)), camera.up),
      -dx - scaledPanX,
    );
    const adjY = vec3.scale([0, 0, 0], camera.up, -dy - scaledPanY);
    const adj = vec3.add([0, 0, 0], adjX, adjY);
    const newEye = vec3.add([0, 0, 0], camera.eye, adj);

    this.setCameraAttrs({
      center: vec3.add([0, 0, 0], camera.center, adj),
      eye: newEye,
      fovy: newFovy,
    });
  }

  private pan(dx: number, dy: number) {
    const { camera, height, width } = this.state;
    const { view } = calcCamera(
      {
        center: [0, 0, 0],
        eye: [0, 0, vec3.distance(camera.eye, camera.center)],
        fovy: camera.fovy,
        showPerspective: false,
        up: [0, 1, 0],
      },
      width,
      height,
    );
    const scale = 2 / width / view[0];
    const scaledDx = dx * scale;
    const scaledDy = dy * scale;
    const n = vec3.normalize(
      [0, 0, 0],
      vec3.cross([0, 0, 0], camera.up, vec3.sub([0, 0, 0], camera.eye, camera.center)),
    );

    this.setCameraAttrs({
      center: vec3.add(
        [0, 0, 0],
        camera.center,
        vec3.add([0, 0, 0], vec3.scale([0, 0, 0], n, -scaledDx), vec3.scale([0, 0, 0], camera.up, -scaledDy)),
      ),
      eye: vec3.add(
        [0, 0, 0],
        camera.eye,
        vec3.add([0, 0, 0], vec3.scale([0, 0, 0], n, -scaledDx), vec3.scale([0, 0, 0], camera.up, -scaledDy)),
      ),
    });
  }

  renderDataBlock(label: string, value: string): React.JSX.Element {
    return (
      <div className="data-block">
        <div className="item">{label}</div>
        <div className="value">{value}</div>
      </div>
    );
  }

  render(): React.JSX.Element {
    const { height, isInverting, sending, speedLevel, width, workspace } = this.state;
    const LANG = i18n.lang.beambox.path_preview;
    const { g0TimeReal, g1TimeReal } = this.gcodePreview;
    const cutShare = g1TimeReal / (g0TimeReal + g1TimeReal);
    // Cut + travel are split from the displayed total so the three values always add up.
    const durations = splitPreviewDuration(
      this.simTimeMax * this.timeDisplayRatio * 60,
      Number.isFinite(cutShare) ? cutShare : 0,
    );

    return (
      <div className={styles.container}>
        <div className={styles.main} id="path-preview-panel" style={{ touchAction: 'none', userSelect: 'none' }}>
          <Pointable
            aria-label={i18n.lang.topbar.task_preview}
            className={styles.surface}
            onPointerCancel={this.onPointerCancel}
            onPointerDown={this.onPointerDown}
            onPointerMove={this.onPointerMove}
            onPointerUp={this.onPointerUp}
            onWheel={this.wheel}
            role="main"
            style={{ height, width }}
            tabIndex={this.isTaskLoaded ? 0 : -1}
            touchAction="none"
            {...pointerFocusGuard}
          >
            <canvas
              height={Math.round(height * window.devicePixelRatio)}
              key={this.pendingRenderer ? 'pending' : this.flatVertices ? 'flat' : 'gl'}
              ref={this.setCanvas}
              style={{ height, visibility: this.isTaskLoaded ? 'visible' : 'hidden', width }}
              width={Math.round(width * window.devicePixelRatio)}
            />
          </Pointable>
          {!this.isTaskLoaded ? (
            <PreviewPreparation onCancel={this.cancelPreparation} progress={this.state.preparation} />
          ) : (
            <>
              <div className={styles['tools-panel']}>
                <ProgressBar
                  elapsedLabel={this.transferTime(workspace.simTime)}
                  handleSimTimeChange={this.handleSimTimeChange}
                  simTime={workspace.simTime}
                  simTimeMax={this.simTimeMax}
                  totalLabel={durations.total}
                />
                <div className={styles.options}>
                  {this.renderPlayButtons()}
                  <div className={styles['current-time']}>
                    {`${this.transferTime(workspace.simTime, ':')} / ${this.transferTime(this.simTimeMax, ':')}`}
                  </div>
                  <div className={styles['speed-control']}>
                    <label className={styles.label} htmlFor="speed">
                      {LANG.play_speed}
                    </label>
                    <input
                      aria-label={LANG.play_speed}
                      aria-valuetext={getSpeedValueText(speedRatio[speedLevel])}
                      id="speed"
                      max={speedRatio.length - 1}
                      min={0}
                      onChange={(e) => this.handleSpeedLevelChange(e.target.valueAsNumber)}
                      step="1"
                      type="range"
                      value={speedLevel}
                    />
                    <span>{this.renderSpeed()}</span>
                  </div>
                </div>
              </div>
              <ZoomBlock
                className={styles['zoom-block']}
                getZoom={() => this.camera.scale}
                resetView={this.resetView}
                setZoom={this.setScale}
              />
            </>
          )}
        </div>
        <SidePanel
          currentPosition={this.renderPosition()}
          cutDist={`${Math.round(this.gcodePreview.g1DistReal)} mm`}
          estTime={durations.total}
          handleStartHere={this.handleStartHere}
          isInverting={isInverting}
          isLoaded={this.isTaskLoaded}
          layerTimes={this.prepared?.result.layerTimes}
          legend={this.legendContent}
          lightTime={durations.cut}
          localOnly={this.props.localOnly}
          onOutput={this.handleOutput}
          onPrepareTask={this.props.onPrepareTask}
          onToggleInvert={this.toggleIsInverting}
          onToggleTraversal={this.toggleTraversalMoves}
          onUploadCanvases={this.uploadToQueue}
          rapidDist={`${Math.round(this.gcodePreview.g0DistReal)} mm`}
          rapidTime={durations.travel}
          sendElapsed={sending?.elapsed ?? this.transferTime(workspace.simTime, ':')}
          sendingAs={sending?.as}
          sendingTo={sending?.destination}
          sendPercent={sending?.percent ?? this.currentPercent()}
          sendState={this.currentSendState()}
          showTraversal={workspace.showTraversal}
          size={this.renderSize()}
        />
      </div>
    );
  }
}

export default PathPreview;
