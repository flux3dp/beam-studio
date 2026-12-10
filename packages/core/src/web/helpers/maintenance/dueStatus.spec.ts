import dayjs from 'dayjs';

import type { Cadence, MaintenanceTask } from '@core/app/constants/maintenance';

import type { MachineUsage, TaskRecord, TaskUsage } from './records';
import {
  dueSoonWindow,
  evaluateTask,
  hoursLimitOf,
  intervalDays,
  isUsageTriggered,
  legacyProxyStatus,
  nextDue,
  statusOf,
} from './dueStatus';

const makeTask = (cadence: Cadence, overrides: Partial<MaintenanceTask> = {}): MaintenanceTask => ({
  actionType: 'done',
  area: 'working_area',
  cadence,
  essential: false,
  id: 'test',
  langKey: 'maintain_test',
  ...overrides,
});

const daysAgo = (days: number): TaskRecord => ({ lastDoneAt: dayjs().subtract(days, 'day').toISOString() });

describe('intervalDays', () => {
  it('computes time cadence in days', () => {
    expect(intervalDays({ every: 2, kind: 'time', unit: 'week' }, 'acrylic')).toBe(14);
    expect(intervalDays({ every: 3, kind: 'time', unit: 'month' }, 'acrylic')).toBe(90);
  });

  it('uses the selected material for time_by_material', () => {
    const cadence: Cadence = {
      kind: 'time_by_material',
      map: {
        acrylic: { every: 1, unit: 'week' },
        leather: { every: 2, unit: 'week' },
        paper: { every: 1, unit: 'day' },
        wood: { every: 2, unit: 'week' },
      },
    };

    expect(intervalDays(cadence, 'paper')).toBe(1);
    expect(intervalDays(cadence, 'acrylic')).toBe(7);
  });

  it('proxies per_operation to proxyDays (default 1)', () => {
    expect(intervalDays({ kind: 'per_operation' }, 'acrylic')).toBe(1);
    expect(intervalDays({ kind: 'per_operation', proxyDays: 3 }, 'acrylic')).toBe(3);
  });

  it('returns undefined for condition cadence', () => {
    expect(intervalDays({ kind: 'condition' }, 'acrylic')).toBeUndefined();
  });
});

describe('dueSoonWindow (PRD D11: clamp 15%, min 1, max 14)', () => {
  it('clamps to a minimum of 1 day for short intervals', () => {
    expect(dueSoonWindow(4)).toBe(1);
  });

  it('uses 15% for mid-range intervals', () => {
    expect(dueSoonWindow(60)).toBeCloseTo(9);
  });

  it('caps at 14 days for long intervals', () => {
    expect(dueSoonWindow(200)).toBe(14);
  });
});

describe('statusOf', () => {
  it('returns never when there is no record', () => {
    expect(statusOf(undefined, makeTask({ every: 2, kind: 'time', unit: 'week' }), 'acrylic')).toBe('never');
  });

  it('returns ok well before the due date', () => {
    expect(statusOf(daysAgo(1), makeTask({ every: 2, kind: 'time', unit: 'week' }), 'acrylic')).toBe('ok');
  });

  it('returns duesoon within the window', () => {
    expect(statusOf(daysAgo(13), makeTask({ every: 2, kind: 'time', unit: 'week' }), 'acrylic')).toBe('duesoon');
  });

  it('returns overdue past the due date', () => {
    expect(statusOf(daysAgo(20), makeTask({ every: 2, kind: 'time', unit: 'week' }), 'acrylic')).toBe('overdue');
  });

  it('derives passfail status from lastResult', () => {
    const task = makeTask({ kind: 'condition' }, { actionType: 'passfail' });

    expect(statusOf({ ...daysAgo(0), lastResult: 'pass' }, task, 'acrylic')).toBe('ok');
    expect(statusOf({ ...daysAgo(0), lastResult: 'fail' }, task, 'acrylic')).toBe('overdue');
    expect(statusOf(undefined, task, 'acrylic')).toBe('never');
  });

  it('marks condition (check) tasks ok once checked, never otherwise', () => {
    const task = makeTask({ kind: 'condition' }, { actionType: 'check' });

    expect(statusOf({ lastDoneAt: dayjs().toISOString() }, task, 'acrylic')).toBe('ok');
    expect(statusOf(undefined, task, 'acrylic')).toBe('never');
  });
});

describe('per_operation after completed jobs (Phase 2 PRD §8.2)', () => {
  const perOperation = makeTask({ kind: 'per_operation' });
  const usage = (completedJobs: number, extra: Partial<MachineUsage> = {}): MachineUsage => ({
    completedJobs,
    operatingDays: completedJobs ? 1 : 0,
    runningSeconds: 0,
    trackingSince: '2026-12-01T00:00:00.000Z',
    version: 2,
    ...extra,
  });
  const serviced = (jobsBaseline: number, taskUsage: Partial<TaskUsage> = {}): TaskRecord => ({
    lastDoneAt: '2026-12-08T02:00:00.000Z',
    usage: { jobsBaseline, ...taskUsage },
  });

  it('stays current after service until the next completed job, however long the machine idles', () => {
    const due = evaluateTask(serviced(3), perOperation, 'acrylic', usage(3), dayjs().add(30, 'day'));

    expect(due).toEqual({ reasons: [{ kind: 'after_next_job' }], status: 'ok' });
  });

  it('is overdue from the first completed job since service, dated by the crossing', () => {
    const record = serviced(3, { dueSince: '2026-12-10T05:00:00.000Z' });

    expect(evaluateTask(record, perOperation, 'acrylic', usage(4))).toEqual({
      reasons: [{ at: '2026-12-10T05:00:00.000Z', kind: 'due_since' }],
      status: 'overdue',
    });
    // more jobs do not move the date
    expect(evaluateTask(record, perOperation, 'acrylic', usage(9)).reasons).toEqual([
      { at: '2026-12-10T05:00:00.000Z', kind: 'due_since' },
    ]);
  });

  it('has no amber period and no predicted date', () => {
    expect(statusOf(serviced(0), perOperation, 'acrylic', usage(0))).toBe('ok');
    expect(statusOf(serviced(0), perOperation, 'acrylic', usage(1))).toBe('overdue');
    expect(nextDue(serviced(0), perOperation, 'acrylic')).toBeNull();
  });

  it('shows Never done before first use, and becomes due at the first confirmed job (open decision 4)', () => {
    expect(statusOf(undefined, perOperation, 'acrylic', usage(0))).toBe('never');
    expect(statusOf(undefined, perOperation, 'acrylic')).toBe('never');
    expect(evaluateTask(undefined, perOperation, 'acrylic', usage(1, { lastCompletionAt: 'x' }))).toEqual({
      reasons: [{ at: 'x', kind: 'due_since' }],
      status: 'overdue',
    });
  });

  it('keeps a migrated warning at its prior severity until a completed job', () => {
    const frozen = serviced(0, { legacySeverity: 'duesoon' });

    expect(evaluateTask(frozen, perOperation, 'acrylic', usage(0))).toEqual({
      reasons: [{ kind: 'legacy_review' }],
      status: 'duesoon',
    });
    expect(statusOf(serviced(0, { legacySeverity: 'overdue' }), perOperation, 'acrylic', usage(0))).toBe('overdue');
    expect(statusOf(frozen, perOperation, 'acrylic', usage(1))).toBe('overdue');
  });

  it('ignores the Phase 1 last-used stamp', () => {
    // a Phase 1 caller passing nothing for usage: no observed job, so a serviced row stays current
    expect(statusOf(daysAgo(5), perOperation, 'acrylic')).toBe('ok');
  });
});

describe('legacyProxyStatus (Phase 1 semantics, evaluated once at the upgrade)', () => {
  const perOperation = makeTask({ kind: 'per_operation' });
  const daysAgoIso = (days: number): string => dayjs().subtract(days, 'day').toISOString();

  it('is ok when the machine has not run since it was last cleaned', () => {
    expect(legacyProxyStatus(daysAgo(5), perOperation, undefined)).toBe('ok');
    expect(legacyProxyStatus(daysAgo(1), perOperation, daysAgoIso(5))).toBe('ok');
  });

  it('is overdue once used after cleaning and the proxy day has elapsed', () => {
    expect(legacyProxyStatus(daysAgo(5), perOperation, daysAgoIso(4))).toBe('overdue');
  });

  it('is never without a cleaning', () => {
    expect(legacyProxyStatus(undefined, perOperation, daysAgoIso(4))).toBe('never');
  });
});

describe('hour limits on calendar tasks (M4, test fixture only)', () => {
  // "2 observed hours or 14 days": never part of the production catalog
  const twoHoursOrTwoWeeks = makeTask({ every: 2, kind: 'time', unit: 'week', usageIntervalSeconds: 7200 });
  const now = dayjs('2026-12-10T12:00:00+08:00');
  const machine = (runningSeconds: number): MachineUsage => ({
    completedJobs: 0,
    operatingDays: 0,
    runningSeconds,
    trackingSince: '2026-12-01T00:00:00.000Z',
    version: 2,
  });
  const servicedAt = (daysBefore: number, hoursActivationBaseline?: number): TaskRecord => ({
    lastDoneAt: now.subtract(daysBefore, 'day').toISOString(),
    usage: { hoursActivationBaseline, jobsBaseline: 0, secondsBaseline: hoursActivationBaseline },
  });
  const statusAt = (record: TaskRecord, runningSeconds: number) =>
    evaluateTask(record, twoHoursOrTwoWeeks, 'acrylic', machine(runningSeconds), now);

  it('is due soon at 1:59 and overdue at 2:00 of running since service', () => {
    expect(statusAt(servicedAt(1, 1000), 1000 + 7140).status).toBe('duesoon');
    expect(statusAt(servicedAt(1, 1000), 1000 + 7200).status).toBe('overdue');
    expect(statusAt(servicedAt(1, 1000), 1000 + 7200 * 0.85 - 1).status).toBe('ok');
    expect(statusAt(servicedAt(1, 1000), 1000 + 7200 * 0.85).status).toBe('duesoon');
  });

  it('is overdue on day 14 when the calendar limit comes first', () => {
    const due = statusAt(servicedAt(14, 0), 60);

    expect(due.status).toBe('overdue');
    expect(due.reasons).toEqual([
      { kind: 'hours', limitSeconds: 7200, status: 'ok' },
      { at: expect.anything(), kind: 'date', status: 'overdue' },
    ]);
  });

  it('lists both reasons, hours first, when both limits are reached', () => {
    const due = statusAt(servicedAt(20, 0), 9000);

    expect(due.status).toBe('overdue');
    expect(due.reasons.map((reason) => [reason.kind, 'status' in reason ? reason.status : ''])).toEqual([
      ['hours', 'overdue'],
      ['date', 'overdue'],
    ]);
    expect(isUsageTriggered(due)).toBe(true);
  });

  it('counts no hours before the rule is activated for the service, and shows Never before first service', () => {
    expect(statusAt(servicedAt(1, undefined), 999_999).status).toBe('ok');
    expect(statusAt({}, 999_999).status).toBe('never');
  });

  it('keeps the calendar date as the next-due date', () => {
    expect(nextDue(servicedAt(1, 0), twoHoursOrTwoWeeks, 'acrylic')?.toISOString()).toBe(
      now.add(13, 'day').toISOString(),
    );
  });

  it('reads no hour limit from a task without one', () => {
    expect(hoursLimitOf(makeTask({ every: 2, kind: 'time', unit: 'week' }))).toBeUndefined();
    expect(hoursLimitOf(makeTask({ kind: 'per_operation' }))).toBeUndefined();
    expect(hoursLimitOf(twoHoursOrTwoWeeks)).toBe(7200);
  });
});

describe('isUsageTriggered', () => {
  it('is true only for an overdue usage reason', () => {
    expect(isUsageTriggered({ reasons: [{ kind: 'due_since' }], status: 'overdue' })).toBe(true);
    expect(isUsageTriggered({ reasons: [{ kind: 'legacy_review' }], status: 'overdue' })).toBe(false);
    expect(isUsageTriggered({ reasons: [], status: 'overdue' })).toBe(false);
    expect(
      isUsageTriggered({
        reasons: [
          { kind: 'hours', limitSeconds: 1, status: 'ok' },
          { at: dayjs(), kind: 'date', status: 'overdue' },
        ],
        status: 'overdue',
      }),
    ).toBe(false);
  });
});
