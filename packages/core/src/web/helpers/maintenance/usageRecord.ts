import type { MaintenanceSchedule, MaintenanceTask } from '@core/app/constants/maintenance';
import { getScheduleForModel } from '@core/app/constants/maintenance';

import { hoursLimitOf, legacyProxyStatus } from './dueStatus';
import type { MachineMaintenanceRecord, MachineUsage, TaskRecord, TaskUsage } from './records';

/**
 * Pure transitions of the v2 usage record (Phase 2 PRD §8.3). Storage access lives in `records.ts`;
 * everything here takes a record and returns the next one, so it can be replayed in tests.
 */

/** How many finalized or superseded run ids the terminal watermark remembers. */
const FINALIZED_CAP = 20;

export interface RunCheckpoint {
  /** Instant of this checkpoint; for a completion, the completion instant. */
  at: string;
  /** Some running time of this run could not be observed. */
  coverageLost: boolean;
  /** Seconds credited to this run so far (subsecond remainder included; only whole seconds are committed). */
  cumulativeSeconds: number;
  runId: string;
  seq: number;
  /** Start of the run: the tracking start of a record this run creates. */
  startedAt: string;
  terminal?: 'completed' | 'ended';
}

export type RunCommitResult =
  | { crossedTaskIds: string[]; day?: string; record: MachineMaintenanceRecord; status: 'committed' }
  | { status: 'rejected' };

export const newUsage = (trackingSince: string): MachineUsage => ({
  completedJobs: 0,
  operatingDays: 0,
  runningSeconds: 0,
  trackingSince,
  version: 2,
});

export const currentTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** Calendar date (YYYY-MM-DD) of an instant in the machine's operating zone. */
export const operatingDayOf = (at: Date | string, timeZone: string): string => {
  const date = typeof at === 'string' ? new Date(at) : at;

  try {
    const parts = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', timeZone, year: 'numeric' })
      .formatToParts(date)
      .reduce<Record<string, string>>((acc, { type, value }) => ({ ...acc, [type]: value }), {});

    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

/**
 * Upgrades a Phase 1 record once. Service dates, results, material, nickname, unknown task ids,
 * histories and `lastUsedAt` stay as they were; counters start at zero (past starts are never
 * backfilled). A `per_operation` task whose Phase 1 proxy was due soon or overdue at this moment
 * keeps that severity, frozen as "Last service needs review", until a confirmed completion or a
 * service mark.
 */
export const upgradeRecord = (record: MachineMaintenanceRecord, now = new Date()): MachineMaintenanceRecord => {
  if (record.usage?.version === 2) return record;

  const tasks: Record<string, TaskRecord> = { ...record.tasks };

  getScheduleForModel(record.model)?.tasks.forEach((task) => {
    const taskRecord = tasks[task.id];

    if (task.cadence.kind !== 'per_operation' || !taskRecord?.lastDoneAt) return;

    const legacy = legacyProxyStatus(taskRecord, task, record.lastUsedAt, now);
    const usage: TaskUsage = { jobsBaseline: 0, secondsBaseline: 0 };

    if (legacy === 'duesoon' || legacy === 'overdue') usage.legacySeverity = legacy;

    tasks[task.id] = { ...taskRecord, usage };
  });

  return { ...record, tasks, usage: newUsage(now.toISOString()) };
};

/** A service mark restarts every usage baseline of that task from the machine's current totals. */
export const serviceTaskUsage = (usage: MachineUsage | undefined, task: MaintenanceTask | undefined): TaskUsage => {
  const seconds = usage?.runningSeconds ?? 0;
  const taskUsage: TaskUsage = { jobsBaseline: usage?.completedJobs ?? 0, secondsBaseline: seconds };

  if (hoursLimitOf(task)) taskUsage.hoursActivationBaseline = seconds;

  return taskUsage;
};

/**
 * An hour rule that first applies to an already-serviced task counts from the current total, never
 * from hours run before the rule existed. Never-serviced tasks wait for their first service.
 */
const activateHourRules = (
  tasks: Record<string, TaskRecord>,
  schedule: MaintenanceSchedule | undefined,
  runningSeconds: number,
): Record<string, TaskRecord> => {
  let next = tasks;

  schedule?.tasks.forEach((task) => {
    const taskRecord = next[task.id];

    if (!hoursLimitOf(task) || !taskRecord?.lastDoneAt || taskRecord.usage?.hoursActivationBaseline !== undefined) {
      return;
    }

    const usage: TaskUsage = { jobsBaseline: 0, ...taskRecord.usage, hoursActivationBaseline: runningSeconds };

    next = { ...next, [task.id]: { ...taskRecord, usage } };
  });

  return next;
};

/** On a completion, a `per_operation` task whose job count first passes its baseline is due from now on. */
const applyCompletionToTasks = (
  tasks: Record<string, TaskRecord>,
  schedule: MaintenanceSchedule | undefined,
  completedJobs: number,
  at: string,
): { crossedTaskIds: string[]; tasks: Record<string, TaskRecord> } => {
  const crossedTaskIds: string[] = [];
  let next = tasks;

  schedule?.tasks.forEach((task) => {
    if (task.cadence.kind !== 'per_operation') return;

    const taskRecord = next[task.id];
    const taskUsage = taskRecord?.usage;
    const jobsSince = completedJobs - (taskUsage?.jobsBaseline ?? 0);

    if (jobsSince < 1 || (taskUsage?.dueSince && !taskUsage.legacySeverity)) return;

    const usage: TaskUsage = { jobsBaseline: 0, ...taskUsage, dueSince: taskUsage?.dueSince ?? at };

    delete usage.legacySeverity;

    if (!taskUsage?.dueSince) crossedTaskIds.push(task.id);

    next = { ...next, [task.id]: { ...taskRecord, usage } };
  });

  return { crossedTaskIds, tasks: next };
};

/**
 * Applies one run checkpoint to an upgraded record. Rejected when the run was already finalized or
 * superseded, or when the sequence is not newer than the last committed one — so a retried or
 * replayed write can never count twice. Another unfinished run of the same machine is superseded:
 * its committed seconds stay, it adds no job, and coverage is marked partial.
 */
export const applyRunCheckpoint = (record: MachineMaintenanceRecord, checkpoint: RunCheckpoint): RunCommitResult => {
  const usage = record.usage ?? newUsage(checkpoint.startedAt);
  const { at, coverageLost, cumulativeSeconds, runId, seq, terminal } = checkpoint;

  if (usage.finalizedRuns?.includes(runId)) return { status: 'rejected' };

  const activeRuns = usage.activeRuns ?? [];
  const existing = activeRuns.find(({ id }) => id === runId);

  if (existing && seq <= existing.seq) return { status: 'rejected' };

  const superseded = activeRuns.filter(({ id }) => id !== runId).map(({ id }) => id);
  const schedule = getScheduleForModel(record.model);
  const committedSeconds = existing?.committedSeconds ?? 0;
  const wholeSeconds = Math.max(committedSeconds, Math.floor(cumulativeSeconds));
  const next: MachineUsage = {
    ...usage,
    runningSeconds: usage.runningSeconds + wholeSeconds - committedSeconds,
    timeZone: usage.timeZone ?? currentTimeZone(),
  };
  const finalizedRuns = [...(usage.finalizedRuns ?? []), ...superseded];
  // capture hour-rule activation before this checkpoint's seconds are added
  let tasks = activateHourRules(record.tasks, schedule, usage.runningSeconds);
  let crossedTaskIds: string[] = [];
  let day: string | undefined;

  if (coverageLost || superseded.length > 0) next.partial = true;

  if (terminal) {
    finalizedRuns.push(runId);
    delete next.activeRuns;
  } else {
    next.activeRuns = [{ committedSeconds: wholeSeconds, id: runId, seq }];
  }

  if (terminal === 'completed') {
    next.completedJobs += 1;
    next.lastCompletionAt = at;
    day = operatingDayOf(at, next.timeZone!);

    // completions are serialized in observation order: a clock moved back cannot count a passed day again
    if (!usage.lastCompletionDay || day > usage.lastCompletionDay) {
      next.operatingDays += 1;
      next.lastCompletionDay = day;
    }

    ({ crossedTaskIds, tasks } = applyCompletionToTasks(tasks, schedule, next.completedJobs, at));
  }

  next.finalizedRuns = finalizedRuns.slice(-FINALIZED_CAP);

  return { crossedTaskIds, day, record: { ...record, tasks, usage: next }, status: 'committed' };
};

/** Records the day's reminder impression, or null when that day (or a later one) was already claimed. */
export const applyReminderClaim = (record: MachineMaintenanceRecord, day: string): MachineMaintenanceRecord | null => {
  const { usage } = record;

  if (!usage || (usage.lastReminderDay && usage.lastReminderDay >= day)) return null;

  return { ...record, usage: { ...usage, lastReminderDay: day } };
};
