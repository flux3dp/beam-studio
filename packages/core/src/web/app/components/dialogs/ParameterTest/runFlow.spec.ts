import type { JobOutcome, MachineApi } from './machine';
import { focusOnce, placeCoupon, prepare, runJob, survey } from './runFlow';
import { makeBoard } from './utils/slots';

const board = makeBoard(1, 200, 130, { x: 106.3, y: 5 });
const shift = { x: 96.28, y: -12.66 };
const size = { heightMm: 40, widthMm: 47.5 };

/** A stand-in machine: `ticks` are what the job reports each second, then `outcome` ends it. */
const makeApi = (over: Partial<MachineApi> = {}, ticks: Array<{ progress: number; running: boolean }> = [], outcome: JobOutcome = { state: 'completed' }) => {
  const calls: string[] = [];
  const api: MachineApi = {
    abortJob: jest.fn(async () => void calls.push('abort')),
    bedFrame: jest.fn(),
    beginMotion: jest.fn(async () => void calls.push('begin')),
    checkReady: jest.fn(async () => void calls.push('check')),
    endMotion: jest.fn(async () => void calls.push('end')),
    focusAt: jest.fn(async () => ({ readingMm: 183.6, z: 114.5 })),
    home: jest.fn(),
    isLidOpen: jest.fn(async () => false),
    measure: jest.fn(async () => [183.5, 183.6, 183.7, 183.8]),
    photograph: jest.fn(),
    readSettings: jest.fn(async () => ({ fieldMm: 110, moduleFocusMm: 183.6, toolheadShift: shift, travel: null })),
    quitPlayer: jest.fn(async () => void calls.push('quit')),
    readZ: jest.fn(async () => 114.5),
    startBedCamera: jest.fn(),
    startJob: jest.fn(async () => void calls.push('start')),
    stopBedCamera: jest.fn(),
    waitJob: jest.fn(async (onTick) => {
      for (const tick of ticks) {
        if ((await onTick(tick)) === 'abort') return { reason: '', state: 'failed' as const };
      }

      return outcome;
    }),
    ...over,
  };

  return { api, calls };
};
const running = (n: number) => Array.from({ length: n }, (_, i) => ({ progress: i / n, running: true }));

describe('test parameter test run flow', () => {
  test('a coupon of several slots sits in the middle of the square of slots it takes', () => {
    const place = placeCoupon(board, 1, { heightMm: 100, widthMm: 100 }, shift, 2);

    // two slots each way from slot 1: 120 mm, the coupon 10 mm in from its corner
    expect(place.nozzleOrigin.x - place.slotNozzleOrigin.x).toBeCloseTo(10);
    expect(place.center.x - place.slotNozzleOrigin.x).toBeCloseTo(60);
    expect(place.corners[3].x - place.slotNozzleOrigin.x).toBeCloseTo(115);
  });

  test('a coupon sits in the middle of its slot, in nozzle and in file coordinates', () => {
    const place = placeCoupon(board, 2, size, shift);

    // slot 2 starts 65 mm right of the board's corner
    expect(place.slotNozzleOrigin).toEqual({ x: 171.3, y: 10 });
    expect(place.center).toEqual({ x: 201.3, y: 40 });
    expect(place.nozzleOrigin.x).toBeCloseTo(177.55);
    expect(place.nozzleOrigin.y).toBeCloseTo(20);
    // the canvas is in nozzle coordinates; the task file has the head's offset taken off
    expect(place.fileOrigin).toEqual(place.nozzleOrigin);
    expect(place.taskOrigin.x).toBeCloseTo(81.27);
    expect(place.taskOrigin.y).toBeCloseTo(32.66);
    expect(place.corners).toEqual([
      { x: 176.3, y: 15 },
      { x: 226.3, y: 15 },
      { x: 176.3, y: 65 },
      { x: 226.3, y: 65 },
    ]);
  });

  test('prepare checks the machine before it reads anything, and moves nothing', async () => {
    const { api, calls } = makeApi();

    await expect(prepare(api, 'GALVO_CO2')).resolves.toEqual({ fieldMm: 110, moduleFocusMm: 183.6, toolheadShift: shift, travel: null });
    // nothing moves yet: homing is the caller's, when a step needs the gantry
    expect(calls).toEqual(['check']);
    expect(api.beginMotion).not.toHaveBeenCalled();

    const refused = makeApi({ checkReady: jest.fn().mockRejectedValue(new Error('not idle')) });

    await expect(prepare(refused.api, 'GALVO_CO2')).rejects.toThrow('not idle');
    expect(refused.api.beginMotion).not.toHaveBeenCalled();
  });

  test('a focus is good within 0.15 mm of the nozzle focus, and is never retried by itself', async () => {
    const place = placeCoupon(board, 1, size, shift);
    const near = makeApi({ focusAt: jest.fn(async () => ({ readingMm: 183.75, z: 114.4 })) });
    const far = makeApi({ focusAt: jest.fn(async () => ({ readingMm: 183.8, z: 114.4 })) });

    expect(await focusOnce(near.api, place)).toMatchObject({ ok: true, readingMm: 183.75, z: 114.4 });
    expect(await focusOnce(far.api, place)).toMatchObject({ ok: false, readingMm: 183.8 });
    expect(far.api.focusAt).toHaveBeenCalledTimes(1);
    expect(far.api.focusAt).toHaveBeenCalledWith(place.center);
  });

  test('the survey keeps every focus attempt and the corner distances, and limits their spread per head', async () => {
    const place = placeCoupon(board, 1, size, shift);
    const attempts = [
      { at: 't1', ok: false, readingMm: 184.1, z: 114.0 },
      { at: 't2', ok: true, readingMm: 183.6, z: 114.5 },
    ];
    const { api } = makeApi({ measure: jest.fn(async () => [183.5, 183.6, 183.7, 183.9]) });
    const co2 = await survey(api, 'GALVO_CO2', place, attempts);

    expect(api.measure).toHaveBeenCalledWith(place.corners);
    expect(co2.focus).toEqual({
      attempts: [
        { at: 't1', readingMm: 184.1 },
        { at: 't2', readingMm: 183.6 },
      ],
      centerMm: 183.6,
      cornersMm: [183.5, 183.6, 183.7, 183.9],
      targetMm: 183.6,
      zAtFocus: 114.5,
    });
    expect(co2).toMatchObject({ spreadMm: 0.4, spreadOk: true });
    expect(await survey(api, 'GALVO_MOPA', place, attempts)).toMatchObject({ spreadMm: 0.4, spreadOk: false });
  });

  test('a job leaves raw mode, starts, and is done when the platform is where the head focus puts it', async () => {
    const { api, calls } = makeApi({ readZ: jest.fn(async () => 96.9) }, running(12));
    const progress: number[] = [];
    const run = await runJob(api, { moduleFocusMm: 201.2, onProgress: (p) => progress.push(p), task: new Blob(), zAtFocus: 114.5 });

    expect(calls).toEqual(['end', 'start', 'quit']);
    expect(run).toMatchObject({ expectedDropMm: 17.6, state: 'done', zAtWork: 96.9 });
    expect(progress).toHaveLength(12);
    // looked at only after the set-up seconds, and only until Z read the same twice
    expect(api.readZ).toHaveBeenCalledTimes(2);
  });

  test('a job at the wrong height is aborted: the stored focus distance did not reach the platform', async () => {
    // set to 195 (a 11.4 mm drop) but the platform went down 17.6 mm all the same
    const { api, calls } = makeApi({ readZ: jest.fn(async () => 96.9) }, running(20));
    const run = await runJob(api, { moduleFocusMm: 195, task: new Blob(), zAtFocus: 114.5 });

    expect(run.state).toBe('aborted');
    expect(run.abortReason).toBe('平台高度不符：應下降 11.40 mm，實際 17.60 mm');
    expect(run.zAtWork).toBe(96.9);
    expect(calls).toEqual(['end', 'start', 'abort', 'quit']);
  });

  test('Z still moving is not judged', async () => {
    let z = 114.5;
    const { api } = makeApi({ readZ: jest.fn(async () => (z -= 1)) }, running(14));
    const run = await runJob(api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 });

    // never the same twice while running, so the check falls to the end of the job, where it fails
    expect(api.abortJob).not.toHaveBeenCalled();
    expect(run.state).toBe('aborted');
  });

  test('a job too short to be checked while running is checked when it ends', async () => {
    const good = makeApi({}, running(3));

    expect(await runJob(good.api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 })).toMatchObject({
      expectedDropMm: 0,
      state: 'done',
      zAtWork: 114.5,
    });

    const bad = makeApi({ readZ: jest.fn(async () => 96.9) }, running(3));

    expect(await runJob(bad.api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 })).toMatchObject({
      state: 'aborted',
      zAtWork: 96.9,
    });
  });

  test('a finished job whose height can no longer be read is done all the same, the height left out', async () => {
    const { api } = makeApi({ readZ: jest.fn(async () => Promise.reject(new Error('TIMEOUT'))) }, running(3));
    const run = await runJob(api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 });

    expect(run.state).toBe('done');
    expect(run.zAtWork).toBeUndefined();
  });

  test('the player is quit when the job is over, after the height was read from it', async () => {
    const order: string[] = [];
    const { api } = makeApi({ readZ: jest.fn(async () => (order.push('z'), 114.5)) }, running(3));

    (api.quitPlayer as jest.Mock).mockImplementation(async () => void order.push('quit'));
    await runJob(api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 });
    expect(order).toEqual(['z', 'quit']);
  });

  test('a job is recorded with the time the export gave and the time it was seen running', async () => {
    let clock = 1000;
    const ticks = [{ progress: 0, running: false }, ...running(3)];
    const { api } = makeApi({}, ticks);

    (api.waitJob as jest.Mock).mockImplementation(async (onTick) => {
      for (const tick of ticks) {
        clock += 20000;
        await onTick(tick);
      }

      clock += 20000;

      return { state: 'completed' };
    });

    const run = await runJob(api, { estimatedS: 55, moduleFocusMm: 183.6, now: () => clock, task: new Blob(), zAtFocus: 114.5 });

    // running from the second look to the end: three looks 20 s apart, counted from the first of them
    expect(run).toMatchObject({ actualS: 60, estimatedS: 55, state: 'done' });
  });

  test('a job the machine stops is recorded with its reason and not checked further', async () => {
    const { api } = makeApi({}, running(2), { reason: '機器回報錯誤：ALARM', state: 'failed' });
    const run = await runJob(api, { moduleFocusMm: 183.6, task: new Blob(), zAtFocus: 114.5 });

    expect(run).toMatchObject({ abortReason: '機器回報錯誤：ALARM', expectedDropMm: 0, state: 'aborted' });
    expect(api.readZ).not.toHaveBeenCalled();
  });
});
