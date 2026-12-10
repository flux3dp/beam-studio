import * as maintenanceConstants from '@core/app/constants/maintenance';
import type { MaintenanceSchedule } from '@core/app/constants/maintenance';

import { evaluateTask, statusOf } from './dueStatus';
import { essentialCounts } from './essentialCounts';
import type { MachineMaintenanceRecord } from './records';
import type { RunCheckpoint } from './usageRecord';
import {
  applyReminderClaim,
  applyRunCheckpoint,
  newUsage,
  operatingDayOf,
  serviceTaskUsage,
  upgradeRecord,
} from './usageRecord';

const history = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ at: `2026-11-0${i + 1}T03:00:00.000Z`, result: 'done' as const }));

/** A record exactly as Phase 1 (PR #931) stored it: no `usage`, no task `usage`, a `lastUsedAt` gate. */
const phase1Record = (): MachineMaintenanceRecord => ({
  lastUsedAt: '2026-12-09T03:00:00.000Z',
  machineKey: 'FBB2TEST0001',
  model: 'fbb2',
  nickname: 'Lab',
  primaryMaterial: 'acrylic',
  tasks: {
    // cleaned, then used: the Phase 1 proxy made it overdue a day after the cleaning
    chassis: { history: history(5), lastDoneAt: '2026-12-08T03:00:00.000Z', lastResult: 'done' },
    // cleaned after the last use: current
    honeycomb: { history: history(2), lastDoneAt: '2026-12-09T09:00:00.000Z', lastResult: 'done' },
    // an id no current schedule knows
    retired_task: { history: history(1), lastDoneAt: '2026-10-01T03:00:00.000Z', lastResult: 'done' },
    tube: { history: history(1), lastDoneAt: '2026-12-01T03:00:00.000Z', lastResult: 'fail' },
  },
});

const NOW = new Date('2026-12-10T04:00:00.000Z');

const checkpoint = (overrides: Partial<RunCheckpoint> = {}): RunCheckpoint => ({
  at: '2026-12-10T04:00:00.000Z',
  coverageLost: false,
  cumulativeSeconds: 0,
  runId: 'run-1',
  seq: 1,
  startedAt: '2026-12-10T03:45:00.000Z',
  ...overrides,
});

const committed = (record: MachineMaintenanceRecord, cp: RunCheckpoint) => {
  const result = applyRunCheckpoint(record, cp);

  if (result.status !== 'committed') throw new Error('rejected');

  return result;
};

describe('upgradeRecord (M5, PRD §8.3 rule 1)', () => {
  it('keeps every Phase 1 field and starts counters at zero', () => {
    const legacy = phase1Record();
    const upgraded = upgradeRecord(legacy, NOW);

    expect(upgraded.usage).toEqual(newUsage(NOW.toISOString()));
    expect(upgraded.lastUsedAt).toBe(legacy.lastUsedAt);
    expect(upgraded.nickname).toBe('Lab');
    expect(upgraded.primaryMaterial).toBe('acrylic');
    expect(upgraded.tasks.chassis.history).toHaveLength(5);
    expect(upgraded.tasks.chassis.lastDoneAt).toBe('2026-12-08T03:00:00.000Z');
    expect(upgraded.tasks.retired_task).toEqual(legacy.tasks.retired_task);
    expect(upgraded.tasks.tube).toEqual(legacy.tasks.tube);
  });

  it('freezes a due Phase 1 proxy as "needs review" and leaves a current one current', () => {
    const upgraded = upgradeRecord(phase1Record(), NOW);
    const schedule = maintenanceConstants.getScheduleForModel('fbb2')!;
    const task = (id: string) => schedule.tasks.find((item) => item.id === id)!;

    expect(upgraded.tasks.chassis.usage).toEqual({ jobsBaseline: 0, legacySeverity: 'overdue', secondsBaseline: 0 });
    expect(upgraded.tasks.honeycomb.usage).toEqual({ jobsBaseline: 0, secondsBaseline: 0 });
    expect(evaluateTask(upgraded.tasks.chassis, task('chassis'), 'acrylic', upgraded.usage)).toEqual({
      reasons: [{ kind: 'legacy_review' }],
      status: 'overdue',
    });
    expect(statusOf(upgraded.tasks.honeycomb, task('honeycomb'), 'acrylic', upgraded.usage)).toBe('ok');
    // the failed inspection keeps its warning
    expect(statusOf(upgraded.tasks.tube, task('tube'), 'acrylic', upgraded.usage)).toBe('overdue');
  });

  it('keeps the same badge count as Phase 1 showed', () => {
    const schedule = maintenanceConstants.getScheduleForModel('fbb2')!;
    const upgraded = upgradeRecord(phase1Record(), NOW);

    expect(essentialCounts(schedule, upgraded, 'acrylic').overdue).toBe(1);
  });

  it('upgrades once: an upgraded record comes back unchanged', () => {
    const upgraded = upgradeRecord(phase1Record(), NOW);

    expect(upgradeRecord(upgraded, new Date('2027-01-01T00:00:00.000Z'))).toBe(upgraded);
  });

  it('upgrades a record without tasks or with a model that has no schedule', () => {
    const upgraded = upgradeRecord({ machineKey: 'K', model: 'fpm1', tasks: {} } as MachineMaintenanceRecord, NOW);

    expect(upgraded.usage?.version).toBe(2);
  });
});

describe('applyRunCheckpoint (PRD §8.1, §8.3)', () => {
  const base = () => upgradeRecord(phase1Record(), NOW);

  it('adds whole seconds and keeps the subsecond remainder for the next checkpoint', () => {
    const first = committed(base(), checkpoint({ cumulativeSeconds: 10.7 }));

    expect(first.record.usage!.runningSeconds).toBe(10);

    const second = committed(first.record, checkpoint({ cumulativeSeconds: 21.4, seq: 2 }));

    expect(second.record.usage!.runningSeconds).toBe(21);
    expect(second.record.usage!.activeRuns).toEqual([{ committedSeconds: 21, id: 'run-1', seq: 2 }]);
    expect(second.record.usage!.completedJobs).toBe(0);
  });

  it('rejects a retried or older sequence, so nothing counts twice', () => {
    const first = committed(base(), checkpoint({ cumulativeSeconds: 30, seq: 2 }));

    expect(applyRunCheckpoint(first.record, checkpoint({ cumulativeSeconds: 30, seq: 2 })).status).toBe('rejected');
    expect(applyRunCheckpoint(first.record, checkpoint({ cumulativeSeconds: 90, seq: 1 })).status).toBe('rejected');
  });

  it('counts one completed job and one operating day, and makes per-operation rows due from this job', () => {
    const done = committed(base(), checkpoint({ cumulativeSeconds: 900, terminal: 'completed' }));
    const { usage } = done.record;

    expect(usage).toMatchObject({ completedJobs: 1, operatingDays: 1, runningSeconds: 900 });
    expect(usage!.lastCompletionDay).toBe('2026-12-10');
    expect(usage!.activeRuns).toBeUndefined();
    expect(usage!.finalizedRuns).toEqual(['run-1']);
    expect(done.crossedTaskIds.sort()).toEqual(['chassis', 'honeycomb']);
    expect(done.record.tasks.chassis.usage).toEqual({
      dueSince: '2026-12-10T04:00:00.000Z',
      jobsBaseline: 0,
      secondsBaseline: 0,
    });
  });

  it('ignores a duplicate completion of a finalized run', () => {
    const done = committed(base(), checkpoint({ terminal: 'completed' }));

    expect(applyRunCheckpoint(done.record, checkpoint({ seq: 5, terminal: 'completed' })).status).toBe('rejected');
  });

  it('counts three same-day jobs as three jobs and one day; later jobs keep the first "due since"', () => {
    let record = base();

    ['04:00', '06:00', '09:30'].forEach((time, index) => {
      record = committed(
        record,
        checkpoint({ at: `2026-12-10T${time}:00.000Z`, runId: `run-${index}`, terminal: 'completed' }),
      ).record;
    });

    expect(record.usage).toMatchObject({ completedJobs: 3, operatingDays: 1 });
    expect(record.tasks.honeycomb.usage?.dueSince).toBe('2026-12-10T04:00:00.000Z');
  });

  it('counts a run across midnight once, on its completion date', () => {
    // 23:50 → 00:10 in Taipei (the test zone)
    const first = committed(
      base(),
      checkpoint({ at: '2026-12-09T15:00:00.000Z', runId: 'evening', terminal: 'completed' }),
    );
    const second = committed(
      first.record,
      checkpoint({
        at: '2026-12-10T16:10:00.000Z',
        runId: 'overnight',
        startedAt: '2026-12-10T15:50:00.000Z',
        terminal: 'completed',
      }),
    );

    expect(first.day).toBe('2026-12-09');
    expect(second.day).toBe('2026-12-11');
    expect(second.record.usage).toMatchObject({ completedJobs: 2, operatingDays: 2 });
  });

  it('cannot count a passed day again after the clock moves back', () => {
    const later = committed(base(), checkpoint({ at: '2026-12-12T04:00:00.000Z', terminal: 'completed' }));
    const earlier = committed(
      later.record,
      checkpoint({ at: '2026-12-11T04:00:00.000Z', runId: 'run-2', terminal: 'completed' }),
    );

    expect(earlier.record.usage).toMatchObject({ completedJobs: 2, lastCompletionDay: '2026-12-12', operatingDays: 1 });
  });

  it('keeps the operating zone of the first observation when the computer travels', () => {
    const record = { ...base(), usage: { ...base().usage!, timeZone: 'America/Los_Angeles' } };
    // 04:00 UTC is still the 9th in Los Angeles, the 10th in Taipei
    const done = committed(record, checkpoint({ terminal: 'completed' }));

    expect(done.day).toBe('2026-12-09');
    expect(done.record.usage!.timeZone).toBe('America/Los_Angeles');
  });

  it('fixes the zone at the first observation', () => {
    const done = committed(base(), checkpoint({ cumulativeSeconds: 5 }));

    expect(done.record.usage!.timeZone).toBe('Asia/Taipei');
  });

  it('ends an aborted run with its seconds and no job', () => {
    const ended = committed(base(), checkpoint({ cumulativeSeconds: 120, terminal: 'ended' }));

    expect(ended.record.usage).toMatchObject({ completedJobs: 0, operatingDays: 0, runningSeconds: 120 });
    expect(ended.crossedTaskIds).toEqual([]);
  });

  it('marks coverage partial when observation was lost', () => {
    expect(committed(base(), checkpoint({ coverageLost: true })).record.usage!.partial).toBe(true);
    expect(committed(base(), checkpoint()).record.usage!.partial).toBeUndefined();
  });

  it('supersedes an unfinished run of the same machine: partial coverage, and its late end is rejected', () => {
    const crashed = committed(base(), checkpoint({ cumulativeSeconds: 60, runId: 'crashed' })).record;
    const next = committed(crashed, checkpoint({ cumulativeSeconds: 5, runId: 'next' })).record;

    expect(next.usage).toMatchObject({ partial: true, runningSeconds: 65 });
    expect(next.usage!.finalizedRuns).toEqual(['crashed']);
    expect(applyRunCheckpoint(next, checkpoint({ runId: 'crashed', seq: 9, terminal: 'completed' })).status).toBe(
      'rejected',
    );
  });

  it('caps the terminal watermark', () => {
    let record = base();

    for (let i = 0; i < 30; i += 1) {
      record = committed(record, checkpoint({ runId: `r${i}`, terminal: 'ended' })).record;
    }

    expect(record.usage!.finalizedRuns).toHaveLength(20);
    expect(record.usage!.finalizedRuns!.at(-1)).toBe('r29');
  });
});

describe('hour-rule activation and service baselines (M4)', () => {
  const fixture: MaintenanceSchedule = {
    areaOrder: ['working_area'],
    tasks: [
      {
        actionType: 'done',
        area: 'working_area',
        cadence: { every: 2, kind: 'time', unit: 'week', usageIntervalSeconds: 7200 },
        essential: true,
        id: 'lube',
        langKey: 'lube',
      },
      {
        actionType: 'done',
        area: 'working_area',
        cadence: { kind: 'per_operation' },
        essential: true,
        id: 'honeycomb',
        langKey: 'honeycomb_table',
      },
    ],
  };

  beforeEach(() => {
    jest.spyOn(maintenanceConstants, 'getScheduleForModel').mockReturnValue(fixture);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts a serviced task counting from the total at activation, never from earlier hours', () => {
    const record: MachineMaintenanceRecord = {
      machineKey: 'K',
      model: 'fbb2',
      tasks: { lube: { lastDoneAt: '2026-12-01T00:00:00.000Z', usage: { jobsBaseline: 0, secondsBaseline: 0 } } },
      usage: { ...newUsage('2026-11-01T00:00:00.000Z'), runningSeconds: 50_000 },
    };
    const next = committed(record, checkpoint({ cumulativeSeconds: 600 })).record;

    expect(next.tasks.lube.usage?.hoursActivationBaseline).toBe(50_000);
    expect(next.usage!.runningSeconds).toBe(50_600);
  });

  it('leaves a never-serviced hours task waiting for its first service', () => {
    const record: MachineMaintenanceRecord = {
      machineKey: 'K',
      model: 'fbb2',
      tasks: {},
      usage: newUsage('2026-11-01T00:00:00.000Z'),
    };

    expect(committed(record, checkpoint({ cumulativeSeconds: 600 })).record.tasks.lube).toBeUndefined();
  });

  it('restarts both intervals at service, and other tasks and totals keep their values', () => {
    const usage = { ...newUsage('2026-11-01T00:00:00.000Z'), completedJobs: 7, runningSeconds: 9000 };

    expect(serviceTaskUsage(usage, fixture.tasks[0])).toEqual({
      hoursActivationBaseline: 9000,
      jobsBaseline: 7,
      secondsBaseline: 9000,
    });
    expect(serviceTaskUsage(usage, fixture.tasks[1])).toEqual({ jobsBaseline: 7, secondsBaseline: 9000 });
  });
});

describe('applyReminderClaim', () => {
  const record = () => upgradeRecord(phase1Record(), NOW);

  it('claims a day once, and never an earlier day', () => {
    const claimed = applyReminderClaim(record(), '2026-12-10');

    expect(claimed?.usage?.lastReminderDay).toBe('2026-12-10');
    expect(applyReminderClaim(claimed!, '2026-12-10')).toBeNull();
    expect(applyReminderClaim(claimed!, '2026-12-09')).toBeNull();
    expect(applyReminderClaim(claimed!, '2026-12-11')?.usage?.lastReminderDay).toBe('2026-12-11');
  });
});

describe('operatingDayOf', () => {
  it('formats the date in the given zone', () => {
    expect(operatingDayOf('2026-12-10T17:00:00.000Z', 'Asia/Taipei')).toBe('2026-12-11');
    expect(operatingDayOf('2026-12-10T17:00:00.000Z', 'UTC')).toBe('2026-12-10');
  });
});
