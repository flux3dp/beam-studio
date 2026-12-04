import deviceConstants from '@core/app/constants/device-constants';
import type Control from '@core/helpers/api/control';
import { loadJson } from '@core/helpers/device/jsonDataHelper';
import deviceMaster from '@core/helpers/device-master';
import type { FisheyeCameraParameters, FisheyeCameraParametersV4, PerspectiveGrid } from '@core/interfaces/FisheyePreview';

import { SENSOR_OFFSET_MM } from './constants';
import type { Head } from './types';

export interface Point {
  x: number;
  y: number;
}

export interface MachineSettings {
  /** the head's field lens, mm (110 unless the machine says otherwise) */
  fieldMm: number;
  /** the head's focus distance as the machine has it stored */
  moduleFocusMm: number;
  /** nozzle coordinates = file coordinates + this */
  toolheadShift: Point;
  /** how far the gantry may go (machine mm), or null when the machine does not say */
  travel: null | Point;
}

export type JobOutcome = { reason: string; state: 'failed' } | { state: 'completed' };

export interface MachinePhoto {
  blob: Blob;
  /** pixels per mm of the top-down image */
  dpmm: number;
  /** bed position (nozzle coordinates) of the image's top left pixel */
  origin: Point;
}

/**
 * Everything the parameter test asks of the machine. Positions are nozzle coordinates in mm. The flow in
 * runFlow.ts only talks to this, so it can be run against a stand-in.
 */
export interface MachineApi {
  abortJob: () => Promise<void>;
  /** Raw mode, homed, ready to move. */
  beginMotion: () => Promise<void>;
  /** Refuses with a ParameterTestError unless the machine is idle and carries the head. */
  checkReady: (head: Head) => Promise<void>;
  endMotion: () => Promise<void>;
  /** Puts the distance sensor over a point, autofocuses there, and reads the distance afterwards. */
  focusAt: (point: Point) => Promise<{ readingMm: number; z: number }>;
  /** Reads the distance over each point, the platform staying where it is. */
  measure: (points: Point[]) => Promise<number[]>;
  /** True when the machine says its lid is open; null when it cannot tell. Not available in raw mode. */
  isLidOpen: () => Promise<boolean | null>;
  /** Homes again (raw mode). */
  home: () => Promise<void>;
  /** Top-down photo of the area around a point with the head camera. */
  photograph: (point: Point, exposure: number) => Promise<MachinePhoto>;
  /** One top-down frame of the whole bed from the lid camera, between `startBedCamera` and `stopBedCamera`. */
  bedFrame: () => Promise<MachinePhoto & { heightMm: number; widthMm: number }>;
  /** Switches to the lid camera, set up for the whole bed: the lid has to be open, the gantry out of the way. */
  startBedCamera: (surfaceHeightMm: number) => Promise<void>;
  /** Back to the head camera. */
  stopBedCamera: () => Promise<void>;
  /** The platform's Z, readable while a job runs. */
  /**
   * Leaves the job player behind: a finished (or aborted) job stays loaded until it is quit, and raw mode
   * cannot be entered meanwhile. Resolves once the machine reports idle.
   */
  quitPlayer: () => Promise<void>;
  readZ: () => Promise<number>;
  readSettings: (head: Head) => Promise<MachineSettings>;
  /** Uploads and starts a task. */
  startJob: (task: Blob) => Promise<void>;
  /** Resolves when the job ends, one way or the other; `onTick` is called about once a second. */
  waitJob: (onTick: (status: { progress: number; running: boolean }) => Promise<'abort' | void> | void) => Promise<JobOutcome>;
}

export class ParameterTestError extends Error {
  constructor(
    public code: 'camera' | 'focus' | 'height' | 'job' | 'module' | 'motion' | 'not-idle' | 'sensor',
    message: string,
  ) {
    super(message);
  }
}

/** sensor = head + this (set per machine at the factory; the same for every head) */
const SENSOR_OFFSET: Point = SENSOR_OFFSET_MM;
/** The head camera looks at x -180..0, y 0..145 mm from the gantry position. */
const CAMERA_GRID: PerspectiveGrid = { x: [-180, 0, 10], y: [0, 145, 10] };
const CAMERA_DPMM = 10;
/** The lid camera's top-down image: the whole bed (the grid the full-area preview uses), 5 px/mm. */
const BED_GRID: PerspectiveGrid = { x: [0, 920, 20], y: [0, 520, 20] };
const BED_DPMM = 5;
const FEED = 6000;
/** After a move has arrived: the gantry still rings (a reading taken at once wandered by 0.6 mm). */
const SETTLE_MS = 1000;
const SAMPLES = 5;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const getControl = async (): Promise<Control> => (await deviceMaster.getControl()) as unknown as Control;
/** Runs one control command through the socket's queue, so it never goes out on top of another. */
const raw = async (command: string, timeout?: number): Promise<string> => {
  const control = await getControl();

  return control.addTask(control.useRawWaitOKResponse, command, timeout);
};

let position: Point = { x: 0, y: 0 };
/**
 * How far the gantry may go, machine mm: the machine's `galvo_work_range`, read with the settings. The Mopa
 * head parked on the machine narrows the travel whether or not it is the head under test, and nothing says
 * from here whether it is fitted, so the smaller of the two ranges is taken. Unknown until the settings are read.
 */
let travel: null | Point = null;
let fisheyeParams: FisheyeCameraParameters | undefined;
/** null: looked for, and the machine has none */
let bedCameraParams: FisheyeCameraParametersV4 | null | undefined;

/**
 * A move's `ok` only says it was queued. So: the move's own time with margin, then the controller's position
 * until it is the target, then the settle time.
 */
const moveTo = async (target: Point): Promise<void> => {
  // The distance sensor sits 75 mm left of the nozzle, so reading a point near the board's right edge takes
  // the gantry that much further right than the point itself.
  if (target.x < 0 || target.y < 0 || (travel && (target.x > travel.x || target.y > travel.y))) {
    throw new ParameterTestError(
      'motion',
      `要移動到 (${target.x.toFixed(1)}, ${target.y.toFixed(1)})，超出龍門可以移動的範圍` +
        (travel ? `（X 0～${travel.x}、Y 0～${travel.y}）` : '') +
        '。請換靠左或靠上的格位，或把板子往左上移。',
    );
  }

  const distance = Math.hypot(target.x - position.x, target.y - position.y);

  await deviceMaster.rawMove({ f: FEED, x: target.x, y: target.y });
  await sleep((distance / FEED) * 60000 * 1.3 + 500);

  const deadline = Date.now() + 15000;

  for (;;) {
    const { x, y } = await deviceMaster.rawGetStatePos();

    if (Math.abs(x - target.x) < 0.01 && Math.abs(y - target.y) < 0.01) break;

    if (Date.now() > deadline) {
      throw new ParameterTestError('motion', `龍門沒有到達 (${target.x.toFixed(1)}, ${target.y.toFixed(1)})`);
    }

    await sleep(200);
  }

  position = target;
  await sleep(SETTLE_MS);
};

const readDistance = async (gantry: Point): Promise<{ distance: number; z: number }> => {
  const control = await getControl();
  const readings = await control.addTask(control.rawReadSp100, SAMPLES);

  if (readings.some((r) => Math.abs(r.x - gantry.x) > 0.01 || Math.abs(r.y - gantry.y) > 0.01)) {
    throw new ParameterTestError('sensor', '量測時龍門位置變動');
  }

  return { distance: median(readings.map((r) => r.distance)), z: readings[0].z };
};

let sensorOn = false;

/** Measuring light and the stream of readings on. */
const startSensor = async (): Promise<void> => {
  sensorOn = true;
  await raw('M136P305Q1');
  await raw('M136P309Q1');
};

/**
 * Stream and measuring light off, and checked: the switch-off command has been seen answering `error:2` in
 * the middle of the stream, and a stream left running floods every later command (leaving raw mode and
 * starting the job then time out). So it is sent again until the line has gone quiet.
 */
const stopSensor = async (): Promise<void> => {
  if (!sensorOn) return;

  const control = await getControl();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await raw('M136P309Q0', 5000).catch((error) => console.warn('Switching the distance stream off answered', error));
    await sleep(200);

    if (await control.addTask(control.rawIsQuiet, /SP100/, 400)) {
      sensorOn = false;
      await raw('M136P305Q0', 5000).catch((error) => console.warn('Failed to switch the measuring light off', error));

      return;
    }
  }

  throw new ParameterTestError('sensor', '距離感測器的串流關不掉');
};

const sensorOver = (point: Point): Point => ({ x: point.x - SENSOR_OFFSET.x, y: point.y - SENSOR_OFFSET.y });

/** Z settled: the autofocus answers `ok` at once and moves afterwards. */
const waitZStill = async (): Promise<number> => {
  const deadline = Date.now() + 90000;
  let last = Number.NaN;
  let since = Date.now();

  for (;;) {
    const { z } = await deviceMaster.rawGetStatePos();

    if (z !== last) {
      last = z;
      since = Date.now();
    } else if (Date.now() - since >= 1000) {
      return z;
    }

    if (Date.now() > deadline) throw new ParameterTestError('focus', '對焦沒有在 90 秒內完成');

    await sleep(300);
  }
};

const parseSetting = (res: { status: string; value?: string }): any => {
  try {
    return JSON.parse(res.value ?? '');
  } catch {
    return null;
  }
};

export const machineApi: MachineApi = {
  abortJob: async () => {
    await deviceMaster.stop();
    await deviceMaster.quit();
  },
  bedFrame: async () => {
    const picture = await deviceMaster.takeOnePicture({ dpmm: BED_DPMM, timeout: 10 });

    if (!picture?.imgBlob) throw new ParameterTestError('camera', '門蓋相機沒有回傳影像');

    return {
      blob: picture.imgBlob,
      dpmm: BED_DPMM,
      heightMm: BED_GRID.y[1] - BED_GRID.y[0],
      origin: { x: BED_GRID.x[0], y: BED_GRID.y[0] },
      widthMm: BED_GRID.x[1] - BED_GRID.x[0],
    };
  },
  beginMotion: async () => {
    // the camera parameters come over the control connection, which raw mode then holds
    fisheyeParams ??= await deviceMaster.fetchFisheyeParams();

    if (bedCameraParams === undefined) {
      bedCameraParams = await loadJson('fisheye', 'wide-angle.json').then(
        (data) => data as FisheyeCameraParametersV4,
        () => null,
      );
    }

    await deviceMaster.enterRawMode();
    // Always from a known origin: after a restart the controller's coordinates are wherever it woke up.
    await deviceMaster.rawHome();
    position = { x: 0, y: 0 };
  },
  checkReady: async (head) => {
    const report = await deviceMaster.getReport();

    if (report.st_id !== deviceConstants.status.IDLE) {
      throw new ParameterTestError('not-idle', `機器不是閒置狀態（${report.st_label}）`);
    }

    // What the machine reports for a galvo head has not been checked on every firmware: only a head that is
    // clearly the other one is refused.
    const headType = String((await deviceMaster.getDeviceDetailInfo()).head_type ?? '').toUpperCase();
    const other = head === 'GALVO_CO2' ? 'MOPA' : 'CO2';

    if (headType.includes(other)) {
      throw new ParameterTestError('module', `機器上裝的是 ${headType}，和這份記錄的振鏡頭不符`);
    }
  },
  endMotion: async () => {
    try {
      await stopSensor();
    } finally {
      await deviceMaster.endSubTask();
    }
  },
  focusAt: async (point) => {
    const gantry = sensorOver(point);

    await moveTo(gantry);
    // The stream has to be off around the autofocus: it turns the measuring light on by itself.
    await stopSensor();
    await raw('M137P179Q1', 20000);

    const z = await waitZStill();

    try {
      await startSensor();

      const { distance } = await readDistance(gantry);

      return { readingMm: distance, z };
    } finally {
      // never left running: the tester may take minutes over the next button
      await stopSensor();
    }
  },
  home: async () => {
    await deviceMaster.rawHome();
    position = { x: 0, y: 0 };
  },
  isLidOpen: async () => {
    try {
      return (await deviceMaster.getDoorOpen()).value !== '0';
    } catch (error) {
      console.warn('Failed to read the lid state', error);

      return null;
    }
  },
  measure: async (points) => {
    const result: number[] = [];

    try {
      await startSensor();

      for (const point of points) {
        const gantry = sensorOver(point);

        await moveTo(gantry);
        result.push((await readDistance(gantry)).distance);
      }
    } finally {
      await stopSensor();
    }

    return result;
  },
  photograph: async (point, exposure) => {
    // the point in the middle of what the camera sees, the gantry kept on the bed
    const gantry = { x: Math.max(0, point.x + 90), y: Math.max(0, point.y - 72) };

    await moveTo(gantry);
    await deviceMaster.connectCamera();
    // the lid camera may have been the last one used
    await deviceMaster.setCamera(0);

    if (!fisheyeParams || !(await deviceMaster.setFisheyeParam(fisheyeParams))) {
      throw new ParameterTestError('camera', '無法設定相機參數');
    }

    if (!(await deviceMaster.setFisheyePerspectiveGrid(CAMERA_GRID))) {
      throw new ParameterTestError('camera', '無法設定相機範圍');
    }

    await deviceMaster.setCameraExposure(exposure);
    await sleep(1500);
    // the first frame after an exposure change still carries the old exposure
    await deviceMaster.takeOnePicture({ dpmm: CAMERA_DPMM });

    const picture = await deviceMaster.takeOnePicture({ dpmm: CAMERA_DPMM });

    if (!picture?.imgBlob) throw new ParameterTestError('camera', '相機沒有回傳影像');

    return {
      blob: picture.imgBlob,
      dpmm: CAMERA_DPMM,
      origin: { x: gantry.x + CAMERA_GRID.x[0], y: gantry.y + CAMERA_GRID.y[0] },
    };
  },
  readSettings: async (head) => {
    const shift = parseSetting(await deviceMaster.getDeviceSetting('toolhead_shift'))?.[head];
    const galvo = parseSetting(await deviceMaster.getDeviceSetting(head === 'GALVO_CO2' ? 'galvo_co2' : 'galvo_mopa'));

    if (!Array.isArray(shift) || typeof galvo?.focusHeight !== 'number') {
      throw new ParameterTestError('module', '讀不到機器上的模組偏移或對焦距離設定');
    }

    // without the setting the machine falls back on its own default, which is not known here: no limit then
    const range = parseSetting(await deviceMaster.getDeviceSetting('galvo_work_range').catch(() => ({ status: 'error', value: '' })));
    const limits = [range?.galvo, range?.mopa].filter((r) => typeof r?.x === 'number' && typeof r?.y === 'number');

    travel = limits.length ? { x: Math.min(...limits.map((r) => r.x)), y: Math.min(...limits.map((r) => r.y)) } : null;

    return { fieldMm: typeof galvo.workarea === 'number' ? galvo.workarea : 110, moduleFocusMm: galvo.focusHeight, toolheadShift: { x: Number(shift[0]), y: Number(shift[1]) }, travel };
  },
  quitPlayer: async () => {
    const { status } = deviceConstants;
    let seen = 0;

    for (let i = 0; i < 40; i += 1) {
      const id = (await deviceMaster.getReport()).st_id;

      if (id === status.IDLE) return;

      if (id === status.COMPLETED || id === status.ABORTED) {
        seen += 1;

        // The machine answers `play report` from the player itself, but takes `play quit` only once its own
        // status record says the job is over -- and that follows the player by a moment. A quit sent in
        // between is dropped without an answer, and nothing sent after it on this connection is answered
        // either (2026-12-04: quit 5 ms after the first COMPLETED report; the player stayed loaded). So the
        // quit waits until the end has been reported for 3 s, and a quit that got no answer is followed by a
        // fresh connection.
        if (seen > 3) {
          try {
            await deviceMaster.quit();
          } catch (error) {
            console.warn('Failed to quit the player, reconnecting', error);
            await deviceMaster.reconnect().catch((e) => console.warn('Failed to reconnect', e));
            seen = 0;
          }
        }
      }

      await sleep(1000);
    }

    throw new ParameterTestError('not-idle', '工作結束後機器沒有回到閒置狀態（player 沒有退出）');
  },
  readZ: async () => {
    const control = await getControl();
    const report = await control.addTask(control.getI2cSensorReport);

    if (typeof report.z_pos !== 'number') throw new ParameterTestError('height', '讀不到平台高度');

    return report.z_pos;
  },
  startBedCamera: async (surfaceHeightMm) => {
    if (!bedCameraParams) throw new ParameterTestError('camera', '機器上沒有門蓋相機的校正資料');

    await deviceMaster.connectCamera();

    if (!(await deviceMaster.setCamera(1))) throw new ParameterTestError('camera', '無法切換到門蓋相機');

    // the whole-bed image uses the per-region offsets, as the full-area preview does
    if (!(await deviceMaster.setFisheyeParam({ ...bedCameraParams, grids: BED_GRID, offset: undefined }))) {
      throw new ParameterTestError('camera', '無法設定門蓋相機參數');
    }

    await deviceMaster.setFisheyeObjectHeight(surfaceHeightMm);
  },
  startJob: async (task) => {
    await deviceMaster.go(task);
  },
  stopBedCamera: async () => {
    try {
      await deviceMaster.setCamera(0);
    } catch (error) {
      console.warn('Failed to switch back to the head camera', error);
    }

    // a fresh connection next time, so the head camera's settings are not the lid camera's
    deviceMaster.disconnectCamera();
  },
  waitJob: async (onTick) => {
    const { status } = deviceConstants;

    let misses = 0;

    for (;;) {
      await sleep(1000);

      let report: Awaited<ReturnType<typeof deviceMaster.getReport>>;

      // One look that gets no answer says nothing about the job, which runs on the machine regardless.
      try {
        report = await deviceMaster.getReport();
        misses = 0;
      } catch (error) {
        misses += 1;
        console.warn('Failed to read the job state', error);

        if (misses >= 3) throw error;

        continue;
      }

      const id = report.st_id;

      // the player is left loaded: the caller may still read the platform height from it, and quits it after
      if (id === status.COMPLETED) return { state: 'completed' };

      if (id === status.ABORTED || id === status.IDLE) return { reason: '工作被中止', state: 'failed' };

      if (id >= status.PAUSED && id < status.COMPLETED) return { reason: `機器暫停（${report.st_label}）`, state: 'failed' };

      if (id === status.ALARM || id === status.FATAL || report.error?.length) {
        return { reason: `機器回報錯誤：${[report.st_label, ...(report.error ?? [])].join(' ')}`, state: 'failed' };
      }

      const verdict = await onTick({ progress: Number(report.prog ?? 0), running: id === status.RUNNING });

      if (verdict === 'abort') return { reason: '', state: 'failed' };
    }
  },
};
