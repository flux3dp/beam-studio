import DeviceConstants from '@core/app/constants/device-constants';
import { getScheduleForModel } from '@core/app/constants/maintenance';
import * as storageStore from '@core/app/stores/storageStore';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { statusOf } from './dueStatus';
import { markTaskDone } from './records';
import {
  beginRun,
  breakObservation,
  checkpointBeforeService,
  detachObserver,
  observeDiscovery,
  observeReport,
  resetRunTracker,
} from './runTracker';
import { useMaintenanceUsageStore } from './usageStore';

const { ABORTED, COMPLETED, IDLE, PAUSED_FROM_RUNNING, RUNNING, STARTING } = DeviceConstants.status;

const device = { model: 'fbb2', name: 'Lab B', serial: 'FBB2TEST0002', uuid: 'uuid-2' } as IDeviceInfo;
const KEY = 'FBB2TEST0002';
const MONITOR = 'monitor-1';
const SAMPLE_MS = 1500;

const record = () => getStorage('maintenance-records')[KEY];
const usage = () => record()?.usage;

/** One Monitor report, one polling interval after the previous one. */
const report = (stId: number, observer = MONITOR, afterMs = SAMPLE_MS) => {
  jest.advanceTimersByTime(afterMs);
  observeReport(device, stId, observer);
};

/** Reports `stId` every 1.5 s for `seconds`. */
const reportFor = (stId: number, seconds: number) => {
  for (let elapsed = 0; elapsed < seconds * 1000; elapsed += SAMPLE_MS) report(stId);
};

const discovery = (stId: number, afterMs = 3000) => {
  jest.advanceTimersByTime(afterMs);
  observeDiscovery({ ...device, lastAlive: Date.now(), st_id: stId });
};

const taskStatus = (id: string) => {
  const task = getScheduleForModel('fbb2')!.tasks.find((item) => item.id === id)!;

  return statusOf(record()?.tasks[id], task, 'paper', record()?.usage);
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-10T02:00:00.000Z') });
  resetRunTracker();
  setStorage('maintenance-records', {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('M3 · Between classes: observed running time', () => {
  it('counts 10 min + 5 min around a 30 min pause, one job and one day', () => {
    beginRun(device, MONITOR);
    report(STARTING);
    reportFor(RUNNING, 600);
    reportFor(PAUSED_FROM_RUNNING, 1800);
    reportFor(RUNNING, 300);
    report(COMPLETED);

    // within one sampling interval at each of the four boundaries
    expect(usage()!.runningSeconds).toBeGreaterThanOrEqual(900 - 4 * 1.5);
    expect(usage()!.runningSeconds).toBeLessThanOrEqual(900);
    expect(usage()).toMatchObject({ completedJobs: 1, operatingDays: 1 });
    expect(usage()!.partial).toBeUndefined();
  });

  it('checkpoints at most once a minute while running, and on transitions', () => {
    const writes = jest.spyOn(storageStore, 'setStorage');

    beginRun(device, MONITOR);
    reportFor(RUNNING, 125);

    expect(usage()!.runningSeconds).toBeGreaterThanOrEqual(60);
    expect(writes.mock.calls.length).toBeLessThanOrEqual(2);

    report(PAUSED_FROM_RUNNING);

    expect(usage()!.runningSeconds).toBeGreaterThanOrEqual(120);
    expect(writes.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('keeps the seconds of a stopped job and adds no job', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 60);
    report(ABORTED);

    expect(usage()).toMatchObject({ completedJobs: 0, operatingDays: 0 });
    expect(usage()!.runningSeconds).toBeGreaterThanOrEqual(57);
  });

  it('counts a restart as a second operation, never the stale result shown before it', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 30);
    report(COMPLETED);
    beginRun(device, MONITOR);
    // the machine still shows the previous result for a moment
    report(COMPLETED);

    expect(usage()!.completedJobs).toBe(1);

    reportFor(RUNNING, 30);
    report(COMPLETED);

    expect(usage()!.completedJobs).toBe(2);
  });

  it('counts nothing for a job it did not start: failed upload, panel or another computer', () => {
    reportFor(RUNNING, 60);
    report(COMPLETED);
    discovery(COMPLETED);

    expect(record()).toBeUndefined();
  });

  it('skips a connection gap, labels the coverage partial and keeps counting after it', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 60);
    breakObservation(MONITOR);
    report(RUNNING, MONITOR, 4000);

    const beforeResume = usage()!.runningSeconds;

    reportFor(RUNNING, 30);
    report(COMPLETED);

    expect(beforeResume).toBeLessThanOrEqual(60);
    expect(usage()!.runningSeconds).toBeGreaterThanOrEqual(beforeResume + 28);
    expect(usage()!.partial).toBe(true);
  });

  it('skips a gap longer than 10 s between two running reports (sleep, suspension)', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 15);
    report(RUNNING, MONITOR, 120_000);
    report(COMPLETED);

    expect(usage()!.runningSeconds).toBeLessThanOrEqual(15);
    expect(usage()!.partial).toBe(true);
  });

  it('counts duplicate completion reports once, from the Monitor and from discovery', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 10);
    report(COMPLETED);
    report(COMPLETED);
    discovery(COMPLETED);

    expect(usage()!.completedJobs).toBe(1);
  });

  it('ends a job that vanished to idle with its seconds and no job', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 10);
    report(IDLE);

    expect(usage()).toMatchObject({ completedJobs: 0, partial: true });
  });

  it('treats a closed Dashboard as unobserved time', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 30);
    detachObserver(MONITOR);
    jest.advanceTimersByTime(60_000);
    report(RUNNING, 'monitor-2');
    reportFor(RUNNING, 3);
    report(COMPLETED, 'monitor-2');

    expect(usage()!.runningSeconds).toBeLessThanOrEqual(33);
    expect(usage()).toMatchObject({ completedJobs: 1, partial: true });
  });
});

describe('discovery-confirmed ends (Easy API, Dashboard closed)', () => {
  it('completes an attributed run from fresh discovery messages and credits no time', () => {
    beginRun(device);
    discovery(RUNNING);
    discovery(COMPLETED);

    expect(usage()).toMatchObject({ completedJobs: 1, partial: true, runningSeconds: 0 });
  });

  it('ignores a replayed message and one received before the start', () => {
    const before = Date.now() - 1000;

    beginRun(device);
    observeDiscovery({ ...device, lastAlive: before, st_id: RUNNING });
    observeDiscovery({ ...device, lastAlive: before, st_id: COMPLETED });

    expect(record()).toBeUndefined();

    discovery(RUNNING);
    jest.advanceTimersByTime(3000);

    const replay = { ...device, lastAlive: Date.now(), st_id: COMPLETED };

    observeDiscovery(replay);
    observeDiscovery(replay);

    expect(usage()!.completedJobs).toBe(1);
  });
});

describe('M1 · Between sheets: reminder eligibility', () => {
  const completeJob = () => {
    beginRun(device, MONITOR);
    report(STARTING);
    reportFor(RUNNING, 6);
    report(PAUSED_FROM_RUNNING);
    report(RUNNING);
    reportFor(RUNNING, 6);
    report(COMPLETED);
  };

  beforeEach(() => {
    markTaskDone(KEY, 'fbb2', 'chassis', 'done', undefined, 'Lab B');
    markTaskDone(KEY, 'fbb2', 'honeycomb', 'done', undefined, 'Lab B');
    jest.advanceTimersByTime(2 * 24 * 3600 * 1000);
  });

  it('keeps both rows current while waiting, starting and resuming', () => {
    beginRun(device, MONITOR);
    report(STARTING);
    reportFor(RUNNING, 6);
    report(PAUSED_FROM_RUNNING);
    report(RUNNING);

    expect(taskStatus('chassis')).toBe('ok');
    expect(taskStatus('honeycomb')).toBe('ok');
  });

  it('makes both cleanings due at the first completion and offers one card for them', () => {
    completeJob();

    expect(taskStatus('chassis')).toBe('overdue');
    expect(taskStatus('honeycomb')).toBe('overdue');

    const completion = useMaintenanceUsageStore.getState().completions[KEY];

    expect(completion).toMatchObject({
      crossedTaskIds: ['chassis', 'honeycomb'],
      day: '2026-12-12',
      eligibleTaskIds: ['chassis', 'honeycomb'],
      machineKey: KEY,
      remind: true,
    });
  });

  it('reads three jobs and one operating day after three completions', () => {
    completeJob();
    completeJob();
    completeJob();

    expect(usage()).toMatchObject({ completedJobs: 3, operatingDays: 1 });
    expect(useMaintenanceUsageStore.getState().completions[KEY].crossedTaskIds).toEqual([]);
  });

  it('remembers that reminders were off at completion', () => {
    setStorage('should_remind_maintenance', false);
    completeJob();
    setStorage('should_remind_maintenance', true);

    expect(useMaintenanceUsageStore.getState().completions[KEY].remind).toBe(false);
  });

  it('clears the completion when the machine starts another run', () => {
    completeJob();
    beginRun(device, MONITOR);

    expect(useMaintenanceUsageStore.getState().completions[KEY]).toBeUndefined();
  });
});

describe('storage failures (M6, PRD §8.3 rule 4)', () => {
  it('shows a save error, publishes no completion, and retries the same write later', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 10);

    const writes = jest.spyOn(storageStore, 'setStorage').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    report(COMPLETED);

    expect(useMaintenanceUsageStore.getState().saveErrors[KEY]).toBe(true);
    expect(useMaintenanceUsageStore.getState().completions[KEY]).toBeUndefined();

    writes.mockRestore();
    report(COMPLETED, MONITOR, 6000);

    expect(useMaintenanceUsageStore.getState().saveErrors[KEY]).toBeUndefined();
    expect(useMaintenanceUsageStore.getState().completions[KEY]).toBeDefined();
    expect(usage()!.completedJobs).toBe(1);

    report(COMPLETED, MONITOR, 6000);

    expect(usage()!.completedJobs).toBe(1);
  });

  it('never throws into the Dashboard', () => {
    jest.spyOn(storageStore, 'setStorage').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => {
      beginRun(device, MONITOR);
      reportFor(RUNNING, 3);
      report(COMPLETED);
      detachObserver(MONITOR);
    }).not.toThrow();
  });
});

describe('service during a run (PRD §8.1)', () => {
  it('commits the known running time before the mark and skips the straddling interval', () => {
    beginRun(device, MONITOR);
    reportFor(RUNNING, 30);
    checkpointBeforeService(KEY);

    const atService = usage()!.runningSeconds;

    expect(atService).toBeGreaterThanOrEqual(27);
    expect(usage()!.partial).toBe(true);

    const marked = markTaskDone(KEY, 'fbb2', 'honeycomb', 'done');

    expect(marked.tasks.honeycomb.usage?.secondsBaseline).toBe(atService);

    report(RUNNING);

    expect(usage()!.runningSeconds).toBe(atService);
  });
});
