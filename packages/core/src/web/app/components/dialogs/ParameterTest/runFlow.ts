import { FOCUS_TOLERANCE_MM, NOZZLE_FOCUS_MM, SLOT_SIZE_MM, SURFACE_SPREAD_LIMIT_MM, WORK_HEIGHT_TOLERANCE_MM } from './constants';
import type { MachineApi, MachineSettings, Point } from './machine';
import type { Board, FocusRecord, Head, RunRecord } from './types';
import { slotOrigin } from './utils/slots';

/** Where a coupon goes: everything the steps need, in both coordinate systems. */
export interface Placement {
  /** slot centre and corners (top left, top right, bottom left, bottom right), nozzle coordinates */
  center: Point;
  corners: Point[];
  /**
   * Top left of the coupon on the editor canvas, which is in nozzle coordinates: the export takes the head's
   * offset (toolhead_shift) off itself, reading it from the machine -- which it can only do outside raw mode.
   */
  fileOrigin: Point;
  /** top left of the coupon, nozzle coordinates */
  nozzleOrigin: Point;
  slotNozzleOrigin: Point;
  /** top left of the coupon as the task file has it: nozzle coordinates less the head's offset */
  taskOrigin: Point;
}

/**
 * A coupon sits in the middle of its slot -- or of the square of `span` x `span` slots it starts in the top left
 * of; the distance is read at that area's centre and corners.
 */
export const placeCoupon = (
  board: Board,
  slot: number,
  size: { heightMm: number; widthMm: number },
  toolheadShift: Point,
  span = 1,
): Placement => {
  const side = SLOT_SIZE_MM * span;
  const local = slotOrigin(board, slot);
  const slotNozzleOrigin = { x: board.origin.x + local.x, y: board.origin.y + local.y };
  const nozzleOrigin = {
    x: slotNozzleOrigin.x + (side - size.widthMm) / 2,
    y: slotNozzleOrigin.y + (side - size.heightMm) / 2,
  };
  // the corners are read a little inside the slot, clear of the neighbouring coupons
  const inset = 5;
  const [x0, x1] = [slotNozzleOrigin.x + inset, slotNozzleOrigin.x + side - inset];
  const [y0, y1] = [slotNozzleOrigin.y + inset, slotNozzleOrigin.y + side - inset];

  return {
    center: { x: slotNozzleOrigin.x + side / 2, y: slotNozzleOrigin.y + side / 2 },
    corners: [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x0, y: y1 },
      { x: x1, y: y1 },
    ],
    fileOrigin: nozzleOrigin,
    nozzleOrigin,
    slotNozzleOrigin,
    taskOrigin: { x: nozzleOrigin.x - toolheadShift.x, y: nozzleOrigin.y - toolheadShift.y },
  };
};

/** Idle, right head, settings read. Nothing moves yet: `api.beginMotion()` is the caller's, when it needs to. */
export const prepare = async (api: MachineApi, head: Head): Promise<MachineSettings> => {
  await api.checkReady(head);

  return api.readSettings(head);
};

export interface FocusAttempt {
  at: string;
  ok: boolean;
  readingMm: number;
  z: number;
}

/** One autofocus over the slot centre. Whether to try again after a miss is the tester's call, not this one's. */
export const focusOnce = async (api: MachineApi, placement: Placement): Promise<FocusAttempt> => {
  const { readingMm, z } = await api.focusAt(placement.center);

  return { at: new Date().toISOString(), ok: Math.abs(readingMm - NOZZLE_FOCUS_MM) <= FOCUS_TOLERANCE_MM + 1e-9, readingMm, z };
};

/** The surface around the coupon: the four slot corners, read at the height the focus left the platform at. */
export const survey = async (
  api: MachineApi,
  head: Head,
  placement: Placement,
  attempts: FocusAttempt[],
): Promise<{ focus: FocusRecord; spreadMm: number; spreadOk: boolean }> => {
  const accepted = attempts.at(-1)!;
  const cornersMm = await api.measure(placement.corners);
  const all = [accepted.readingMm, ...cornersMm];
  const spreadMm = Math.round((Math.max(...all) - Math.min(...all)) * 10) / 10;

  return {
    focus: {
      attempts: attempts.map(({ at, readingMm }) => ({ at, readingMm })),
      centerMm: accepted.readingMm,
      cornersMm,
      targetMm: NOZZLE_FOCUS_MM,
      zAtFocus: accepted.z,
    },
    spreadMm,
    spreadOk: spreadMm <= SURFACE_SPREAD_LIMIT_MM[head] + 1e-9,
  };
};

/** Seconds of running before the platform height is looked at: the head set-up moves Z in the first ones. */
const HEIGHT_CHECK_AFTER_TICKS = 8;

/**
 * Runs a task and holds it to the height it should be engraved at. At job start the machine lowers the
 * platform by (head focus - nozzle focus); once Z has stopped moving it is compared with that, and a job at
 * the wrong height is aborted rather than left to finish (a stored focus distance that never reached the
 * mainboard did exactly this). A job too short to be checked while running is checked when it ends.
 */
export const runJob = async (
  api: MachineApi,
  {
    estimatedS,
    inMotion = true,
    moduleFocusMm,
    now = Date.now,
    onProgress,
    task,
    zAtFocus,
  }: {
    estimatedS?: number;
    /** the machine is in raw mode (after a focus); false for the later jobs of a coupon run as several */
    inMotion?: boolean;
    moduleFocusMm: number;
    now?: () => number;
    onProgress?: (progress: number) => void;
    task: Blob;
    zAtFocus: number;
  },
): Promise<RunRecord> => {
  const expectedDropMm = Math.round((moduleFocusMm - NOZZLE_FOCUS_MM) * 1000) / 1000;
  const record: RunRecord = { expectedDropMm, state: 'done', ...(estimatedS === undefined ? {} : { estimatedS }) };
  const heightError = (z: number): null | string => {
    const drop = zAtFocus - z;

    return Math.abs(drop - expectedDropMm) > WORK_HEIGHT_TOLERANCE_MM + 1e-9
      ? `平台高度不符：應下降 ${expectedDropMm.toFixed(2)} mm，實際 ${drop.toFixed(2)} mm`
      : null;
  };
  let runningTicks = 0;
  let lastZ: null | number = null;
  let checked = false;
  let abortReason: null | string = null;
  let runningSince: null | number = null;

  if (inMotion) await api.endMotion();

  await api.startJob(task);

  const outcome = await api.waitJob(async ({ progress, running }) => {
    onProgress?.(progress);

    if (running) runningSince ??= now();

    if (!running || checked) return;

    runningTicks += 1;

    if (runningTicks < HEIGHT_CHECK_AFTER_TICKS) return;

    const z = await api.readZ();

    if (z !== lastZ) {
      lastZ = z;

      return;
    }

    checked = true;
    record.zAtWork = z;
    abortReason = heightError(z);

    if (abortReason) {
      await api.abortJob();

      return 'abort';
    }
  });

  // The player stays loaded until it is quit, whatever way the job ended; the height is read from it first.
  const finish = async (result: RunRecord): Promise<RunRecord> => {
    await api.quitPlayer().catch((error) => console.warn('Failed to quit the player', error));

    return result;
  };

  if (runningSince !== null) record.actualS = Math.round((now() - runningSince) / 1000);

  if (abortReason) return finish({ ...record, abortReason, state: 'aborted' });

  if (outcome.state === 'failed') return finish({ ...record, abortReason: outcome.reason, state: 'aborted' });

  if (!checked) {
    // The job is over: a height that cannot be read any more is left out of the record, not held against it.
    const z = await api.readZ().catch((error) => {
      console.warn('Failed to read the platform height after the job', error);

      return null;
    });

    if (z !== null) {
      record.zAtWork = z;

      const error = heightError(z);

      if (error) return finish({ ...record, abortReason: error, state: 'aborted' });
    }
  }

  return finish(record);
};
