import DeviceConstants from '@core/app/constants/device-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import { snapshotProgress } from '../bug-report/jobProgress';
import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';

const mockUnregister = jest.fn();
let mockDiscoveryListener: ((devices: any[]) => void) | null = null;

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (_id: string, listener: (devices: any[]) => void) => {
      mockDiscoveryListener = listener;

      return mockUnregister;
    },
  },
}));

import { LOST_MS, observe, resetObserver, START_GRACE_MS, startObserving } from './observer';
import { getRecord, listRecords, putRecord, setJobHistoryBackend, updateRecord } from './repository';
import type { JobRecord } from './types';

const { ABORTED, ALARM, COMPLETED, IDLE, PAUSED_FROM_RUNNING, RECONNECTING, RUNNING } = DeviceConstants.status;
const UUID = 'fake-uuid-01';
const T0 = 1_700_000_000_000;

// node's own timer: jsdom has no setImmediate, and the faked globals would hold it
const { setImmediate: realSetImmediate } = jest.requireActual('timers');
const settle = () => new Promise((resolve) => realSetImmediate(resolve));

const accepted = async (overrides: Partial<JobRecord> = {}): Promise<JobRecord> => {
  const record = makeRecord({ endedAt: undefined, id: 'HOST-run', sentAt: T0, status: 'sending', ...overrides });

  await putRecord(record);

  return record;
};

const discovered = (st_id: number, st_prog?: number, lastAlive = Date.now()) =>
  mockDiscoveryListener?.([{ lastAlive, st_id, st_prog, uuid: UUID }]);

describe('job run observer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
    jest.clearAllMocks();
    mockDiscoveryListener = null;
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
  });

  afterEach(() => {
    resetObserver();
    jest.useRealTimers();
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('reports distinguish progress, continued replies and terminal evidence', async () => {
    startObserving(await accepted());
    observe(UUID, { prog: 1, st_id: COMPLETED }, 'monitor');
    expect(snapshotProgress(UUID)?.samples).toEqual([]);

    jest.setSystemTime(T0 + 1_000);
    observe(UUID, { prog: 0.62, st_id: RUNNING }, 'monitor');
    jest.setSystemTime(T0 + 31_000);
    discovered(RUNNING, 0.62);
    discovered(RUNNING, 0.8); // cached replay
    observe('other', { prog: 1, st_id: COMPLETED }, 'monitor');
    observe(UUID, { prog: 1, st_id: RECONNECTING }, 'monitor');

    const trace = snapshotProgress(UUID);

    expect(trace?.lastChangedAt).toBe(T0 + 1_000);
    expect(trace?.samples.at(-1)).toEqual({ at: T0 + 31_000, percent: 62, source: 'discovery', status: 'running' });

    observe(UUID, { st_id: PAUSED_FROM_RUNNING }, 'monitor');
    expect(snapshotProgress(UUID)?.status).toBe('paused');
    observe(UUID, { prog: 1, st_id: RUNNING }, 'monitor');
    expect(snapshotProgress(UUID)).toMatchObject({ lastChangedAt: T0 + 31_000, status: 'running' });
    observe(UUID, { prog: 1, st_id: COMPLETED }, 'monitor');
    expect(snapshotProgress(UUID)?.status).toBe('completed');
    expect(trace?.samples).toHaveLength(2);
    await settle();
  });

  test('replacing a run clears its timeline and timeout never implies completion', async () => {
    startObserving(await accepted());
    observe(UUID, { prog: 0.8, st_id: RUNNING }, 'monitor');
    startObserving(await accepted({ id: 'replacement', sentAt: T0 + 1 }));
    expect(snapshotProgress(UUID)?.samples).toEqual([]);
    jest.advanceTimersByTime(LOST_MS + 11_000);
    expect(snapshotProgress(UUID)?.status).toBe('connection-lost');
    await settle();
  });

  test('records Running, then Completed with observed start and end', async () => {
    const release = jest.fn();

    startObserving(await accepted(), release);
    jest.setSystemTime(T0 + 1_000);
    observe(UUID, { prog: 0.1, st_id: RUNNING }, 'monitor');
    await settle();
    expect((await getRecord('HOST-run'))?.status).toBe('running');

    jest.setSystemTime(T0 + 181_000);
    observe(UUID, { prog: 1, st_id: COMPLETED }, 'monitor');
    await settle();

    const record = (await getRecord('HOST-run'))!;

    expect(record).toMatchObject({ endedAt: T0 + 181_000, startedAt: T0 + 1_000, status: 'completed' });
    expect(record.statusHistory.map(({ status }) => status)).toEqual(['sending', 'running', 'completed']);
    expect(release).toHaveBeenCalledTimes(1);
    expect(mockUnregister).toHaveBeenCalledTimes(1);
  });

  test('a result from before the start never resolves the new run', async () => {
    startObserving(await accepted());
    // the machine still showed the previous job's completion
    observe(UUID, { st_id: COMPLETED }, 'monitor');
    discovered(COMPLETED);
    await settle();
    expect((await getRecord('HOST-run'))?.status).toBe('sending');

    observe(UUID, { st_id: RUNNING }, 'monitor');
    // discovery is a few seconds behind: its idle from before the start proves nothing
    discovered(IDLE);
    await settle();
    expect((await getRecord('HOST-run'))?.status).toBe('running');
  });

  test('discovery follows the run once the Dashboard is closed', async () => {
    startObserving(await accepted());
    jest.setSystemTime(T0 + 1_000);
    discovered(RUNNING, 0.5);
    jest.setSystemTime(T0 + 2_000);
    discovered(ABORTED);
    await settle();

    expect(await getRecord('HOST-run')).toMatchObject({ lastProgress: 0.5, status: 'aborted' });
  });

  test('registering against a cached list cannot make the previous job count as this one', async () => {
    startObserving(await accepted());
    jest.setSystemTime(T0 + 1_000);
    discovered(RUNNING, 0.9, T0 - 100);
    discovered(COMPLETED, 1);
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({ status: 'sending' });

    jest.setSystemTime(T0 + START_GRACE_MS + 1);
    discovered(COMPLETED, 1);
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({ status: 'disconnected', unknownReason: 'unobserved-end' });
  });

  test('only fresh discovery messages can advance the run or extend the watchdog', async () => {
    startObserving(await accepted());
    jest.setSystemTime(T0 + 1_000);
    discovered(RUNNING, 0.3);
    jest.setSystemTime(T0 + 40_000);
    discovered(RUNNING, 0.3, T0 + 1_000);
    discovered(COMPLETED, 1, T0 + 500);
    await jest.advanceTimersByTimeAsync(30_000);
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({
      lastProgress: 0.3,
      lastSeenAt: T0 + 1_000,
      status: 'disconnected',
      unknownReason: 'connection-lost',
    });
  });

  test.each([COMPLETED, ABORTED])(
    'a terminal result for another session (%i) cannot complete this run',
    async (st_id) => {
      startObserving(await accepted());
      observe(UUID, { prog: 0.3, session: 7, st_id: RUNNING }, 'monitor');
      jest.setSystemTime(T0 + 2_000);
      observe(UUID, { prog: 1, session: 8, st_id }, 'monitor');
      await settle();
      expect(await getRecord('HOST-run')).toMatchObject({
        lastProgress: 0.3,
        lastSeenAt: T0,
        status: 'disconnected',
        unknownReason: 'unobserved-end',
      });
    },
  );

  test('an accepted second start on the same machine takes over observation without crediting the first', async () => {
    startObserving(await accepted());
    observe(UUID, { prog: 0.25, st_id: RUNNING }, 'monitor');
    jest.setSystemTime(T0 + 1_000);
    startObserving(await accepted({ id: 'HOST-next', sentAt: T0 + 1_000 }));
    observe(UUID, { prog: 0.75, st_id: RUNNING }, 'monitor');
    observe(UUID, { prog: 1, st_id: COMPLETED }, 'monitor');
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({
      lastProgress: 0.25,
      status: 'disconnected',
      unknownReason: 'unobserved-end',
    });
    expect(await getRecord('HOST-next')).toMatchObject({ status: 'completed' });
  });

  test('delayed publication cannot displace the newer run or disturb another machine', async () => {
    jest.setSystemTime(T0 + 1_000);
    startObserving(await accepted({ id: 'HOST-next', sentAt: T0 + 1_000 }));
    startObserving(await accepted({ id: 'HOST-other', machine: { ...makeRecord().machine, serial: 'B', uuid: 'B' } }));
    startObserving(await accepted());
    observe(UUID, { st_id: RUNNING }, 'monitor');
    observe(UUID, { st_id: COMPLETED }, 'monitor');
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({ status: 'disconnected' });
    expect(await getRecord('HOST-next')).toMatchObject({ status: 'completed' });
    expect(await getRecord('HOST-other')).toMatchObject({ status: 'sending' });
  });

  test('a reused UUID with a different serial cannot report completion for the original machine', async () => {
    startObserving(await accepted());
    jest.setSystemTime(T0 + 1_000);
    discovered(RUNNING, 0.4);
    jest.setSystemTime(T0 + 2_000);
    mockDiscoveryListener?.([{ lastAlive: Date.now(), serial: 'B', st_id: COMPLETED, uuid: UUID }]);
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({ lastProgress: 0.4, status: 'disconnected' });
  });

  test('an alarm on this run followed by the abort is a failure, a plain abort is Stopped', async () => {
    startObserving(await accepted());
    observe(UUID, { st_id: RUNNING }, 'monitor');
    observe(UUID, { error: ['HARDWARE_ERROR', 'LASER_DOWN'], st_id: ALARM }, 'monitor');
    observe(UUID, { st_id: ABORTED }, 'monitor');
    await settle();

    expect(await getRecord('HOST-run')).toMatchObject({ error: 'HARDWARE_ERROR LASER_DOWN', status: 'failed' });
  });

  test('a pause keeps the run, as Paused', async () => {
    startObserving(await accepted());
    observe(UUID, { st_id: RUNNING }, 'monitor');
    observe(UUID, { st_id: PAUSED_FROM_RUNNING }, 'monitor');
    await settle();

    expect((await getRecord('HOST-run'))?.status).toBe('paused');
  });

  test('an idle machine after the run ends it as Outcome unknown, never as Completed', async () => {
    startObserving(await accepted());
    observe(UUID, { st_id: RUNNING }, 'monitor');
    observe(UUID, { st_id: IDLE }, 'monitor');
    await settle();

    const record = (await getRecord('HOST-run'))!;

    expect(record).toMatchObject({ status: 'disconnected', unknownReason: 'unobserved-end' });
    expect(record.endedAt).toBeUndefined();
  });

  test('idle right after the start is waited out, idle after the grace period is not this run', async () => {
    startObserving(await accepted());
    observe(UUID, { st_id: IDLE }, 'monitor');
    await settle();
    expect((await getRecord('HOST-run'))?.status).toBe('sending');

    jest.setSystemTime(T0 + START_GRACE_MS + 1);
    observe(UUID, { st_id: IDLE }, 'monitor');
    await settle();
    expect(await getRecord('HOST-run')).toMatchObject({ status: 'disconnected', unknownReason: 'unobserved-end' });
  });

  test('another session on the machine is not this run', async () => {
    startObserving(await accepted());
    observe(UUID, { session: 7, st_id: RUNNING }, 'monitor');
    observe(UUID, { session: 8, st_id: RUNNING }, 'monitor');
    await settle();

    expect(await getRecord('HOST-run')).toMatchObject({ status: 'disconnected', unknownReason: 'unobserved-end' });
  });

  test('losing the machine leaves the outcome unknown; a later completion cannot resolve it', async () => {
    startObserving(await accepted());
    jest.setSystemTime(T0 + 2_000);
    observe(UUID, { prog: 0.4, st_id: RUNNING }, 'monitor');
    // a reconnecting machine is not an answer
    jest.setSystemTime(T0 + 30_000);
    observe(UUID, { st_id: RECONNECTING }, 'monitor');
    await jest.advanceTimersByTimeAsync(LOST_MS + 10_000);
    await settle();

    const record = (await getRecord('HOST-run'))!;

    expect(record).toMatchObject({
      lastProgress: 0.4,
      lastSeenAt: T0 + 2_000,
      status: 'disconnected',
      unknownReason: 'connection-lost',
    });

    observe(UUID, { st_id: COMPLETED }, 'monitor');
    discovered(COMPLETED);
    await settle();
    expect((await getRecord('HOST-run'))?.status).toBe('disconnected');
  });

  test('a result another tab recorded first stands; this tab stops following', async () => {
    startObserving(await accepted());
    await updateRecord('HOST-run', (record) => ({ ...record, endedAt: T0 + 5, status: 'aborted' }));
    observe(UUID, { st_id: RUNNING }, 'monitor');
    await settle();

    expect((await getRecord('HOST-run'))?.status).toBe('aborted');
    expect(mockUnregister).toHaveBeenCalled();
  });

  test('a finished run trims history to the limit', async () => {
    useGlobalPreferenceStore.setState({ work_manager_max_files: 1 });
    await putRecord(makeRecord({ id: 'HOST-old', sentAt: T0 - 10_000 }));
    startObserving(await accepted());
    observe(UUID, { st_id: RUNNING }, 'monitor');
    observe(UUID, { st_id: COMPLETED }, 'monitor');
    await settle();
    await settle();

    expect((await listRecords()).map(({ id }) => id)).toEqual(['HOST-run']);
  });
});
