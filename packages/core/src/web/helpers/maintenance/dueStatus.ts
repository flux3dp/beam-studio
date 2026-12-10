import dayjs from 'dayjs';
import { sprintf } from 'sprintf-js';

import type { Cadence, MaintenanceTask, MaterialKey } from '@core/app/constants/maintenance';
import type { ILang } from '@core/interfaces/ILang';

import type { MachineUsage, TaskRecord } from './records';

export type MaintenanceStatus = 'duesoon' | 'never' | 'ok' | 'overdue';

/** Share of an hour limit from which the task is due soon (Phase 2 PRD §8.2). */
export const HOURS_DUE_SOON_RATIO = 0.85;

/**
 * Why a task has its status, for the row, the print-out and the job-end reminder. Usage rows say what
 * event they wait for instead of a date the app cannot know:
 * - `date`: calendar limit of a task that also has an hour limit;
 * - `due_since`: `per_operation`, a completed job since the last service — due since the first one;
 * - `after_next_job`: `per_operation`, serviced and no completed job since;
 * - `hours`: hour limit of a calendar task;
 * - `legacy_review`: Phase 1 severity frozen at the upgrade.
 */
export type DueReason =
  | { at: dayjs.Dayjs; kind: 'date'; status: MaintenanceStatus }
  | { at?: string; kind: 'due_since' }
  | { kind: 'after_next_job' }
  | { kind: 'hours'; limitSeconds: number; status: MaintenanceStatus }
  | { kind: 'legacy_review' };

export interface TaskDue {
  /** Hours first when both limits of a task apply (PRD §8.2). */
  reasons: DueReason[];
  status: MaintenanceStatus;
}

const UNIT_DAYS: Record<'day' | 'month' | 'week', number> = { day: 1, month: 30, week: 7 };

const SEVERITY: Record<MaintenanceStatus, number> = { duesoon: 2, never: 0, ok: 1, overdue: 3 };

/**
 * Interval length in days for cadences that have one. `condition` cadences return
 * undefined (they are never clock-due). `per_operation` proxies to `proxyDays` (Phase 1 only).
 */
export const intervalDays = (cadence: Cadence, material: MaterialKey): number | undefined => {
  switch (cadence.kind) {
    case 'condition':
      return undefined;
    case 'per_operation':
      return cadence.proxyDays ?? 1;
    case 'time':
      return cadence.every * UNIT_DAYS[cadence.unit];
    case 'time_by_material': {
      const { every, unit } = cadence.map[material];

      return every * UNIT_DAYS[unit];
    }
    default:
      return undefined;
  }
};

/**
 * due-soon window = clamp(15% of interval, min 1 day, max 14 days), additionally capped at
 * half the interval so the window never exceeds 50% of the cadence on very short intervals.
 */
export const dueSoonWindow = (interval: number): number => Math.min(Math.max(1, interval * 0.15), 14, interval * 0.5);

/** The approved running-time limit of a calendar task, in seconds, or undefined when it has none. */
export const hoursLimitOf = (task: MaintenanceTask | undefined): number | undefined => {
  const cadence = task?.cadence;

  if (cadence?.kind !== 'time' && cadence?.kind !== 'time_by_material') return undefined;

  const limit = cadence.usageIntervalSeconds;

  return limit && limit > 0 ? limit : undefined;
};

/**
 * The clock-based next-due date, or null when the task has no clock: `condition`, `per_operation`
 * (due on completed jobs, not on dates) or never done.
 */
export const nextDue = (
  record: TaskRecord | undefined,
  task: MaintenanceTask,
  material: MaterialKey,
): dayjs.Dayjs | null => {
  if (task.cadence.kind === 'per_operation') return null;

  const interval = intervalDays(task.cadence, material);

  if (interval === undefined || !record?.lastDoneAt) return null;

  return dayjs(record.lastDoneAt).add(interval, 'day');
};

const clockStatus = (due: dayjs.Dayjs, interval: number, now: dayjs.Dayjs): MaintenanceStatus => {
  const diffDays = due.diff(now, 'day', true);

  if (diffDays <= 0) return 'overdue';

  if (diffDays <= dueSoonWindow(interval)) return 'duesoon';

  return 'ok';
};

/**
 * The Phase 1 status of a `per_operation` task: due a proxy day after its last service, once the
 * machine has started a job since. Only the v2 upgrade evaluates it, to freeze what users saw.
 */
export const legacyProxyStatus = (
  record: TaskRecord | undefined,
  task: MaintenanceTask,
  lastUsedAt: string | undefined,
  now = new Date(),
): MaintenanceStatus => {
  if (!record?.lastDoneAt) return 'never';

  if (!lastUsedAt || !dayjs(lastUsedAt).isAfter(dayjs(record.lastDoneAt))) return 'ok';

  const interval = intervalDays(task.cadence, 'paper') ?? 1;

  return clockStatus(dayjs(record.lastDoneAt).add(interval, 'day'), interval, dayjs(now));
};

/** `per_operation`: due after every completed job since the last service (Phase 2 PRD §8.2, open decision 1). */
const evaluatePerOperation = (record: TaskRecord | undefined, usage: MachineUsage | undefined): TaskDue => {
  const taskUsage = record?.usage;
  const jobsSince = (usage?.completedJobs ?? 0) - (taskUsage?.jobsBaseline ?? 0);

  if (taskUsage?.legacySeverity && jobsSince <= 0) {
    return { reasons: [{ kind: 'legacy_review' }], status: taskUsage.legacySeverity };
  }

  // the first confirmed job makes an unmarked row due too (open decision 4)
  if (jobsSince > 0) {
    return { reasons: [{ at: taskUsage?.dueSince ?? usage?.lastCompletionAt, kind: 'due_since' }], status: 'overdue' };
  }

  if (!record?.lastDoneAt) return { reasons: [], status: 'never' };

  return { reasons: [{ kind: 'after_next_job' }], status: 'ok' };
};

/**
 * Status and reasons of one task. `usage` is the machine's observed usage (`record.usage`); without
 * it, usage-based tasks behave as if no job had been observed.
 */
export const evaluateTask = (
  record: TaskRecord | undefined,
  task: MaintenanceTask,
  material: MaterialKey,
  usage?: MachineUsage,
  now = dayjs(),
): TaskDue => {
  const { cadence } = task;

  if (cadence.kind === 'per_operation') return evaluatePerOperation(record, usage);

  // Nothing ever recorded → never.
  if (!record?.lastDoneAt) return { reasons: [], status: 'never' };

  if (task.actionType === 'passfail') {
    return { reasons: [], status: record.lastResult === 'fail' ? 'overdue' : 'ok' };
  }

  // Condition tasks have no clock: any recorded action counts as ok.
  if (cadence.kind === 'condition') return { reasons: [], status: 'ok' };

  const interval = intervalDays(cadence, material) ?? 0;
  const due = dayjs(record.lastDoneAt).add(interval, 'day');
  const dateStatus = clockStatus(due, interval, now);
  const limit = hoursLimitOf(task);

  if (!limit) return { reasons: [], status: dateStatus };

  // until the rule is activated for this service (see usageRecord.activateHourRules), no hours count
  const baseline = record.usage?.hoursActivationBaseline;
  const elapsed = baseline === undefined ? 0 : Math.max(0, (usage?.runningSeconds ?? 0) - baseline);
  let hoursStatus: MaintenanceStatus = 'ok';

  if (elapsed >= limit) hoursStatus = 'overdue';
  else if (elapsed >= limit * HOURS_DUE_SOON_RATIO) hoursStatus = 'duesoon';

  return {
    reasons: [
      { kind: 'hours', limitSeconds: limit, status: hoursStatus },
      { at: due, kind: 'date', status: dateStatus },
    ],
    // whichever limit is reached first; one task either way
    status: SEVERITY[hoursStatus] > SEVERITY[dateStatus] ? hoursStatus : dateStatus,
  };
};

/** Derives the status shown for a task. */
export const statusOf = (
  record: TaskRecord | undefined,
  task: MaintenanceTask,
  material: MaterialKey,
  usage?: MachineUsage,
): MaintenanceStatus => evaluateTask(record, task, material, usage).status;

/**
 * Overdue because of observed use — a completed job or an hour limit — rather than a date or a
 * migrated warning. Only these make the job-end reminder eligible (PRD §7.1).
 */
export const isUsageTriggered = ({ reasons, status }: TaskDue): boolean =>
  status === 'overdue' &&
  reasons.some((reason) => reason.kind === 'due_since' || (reason.kind === 'hours' && reason.status === 'overdue'));

type CadenceLang = ILang['maintenance']['cadence'];

/** Localized cadence label. `time_by_material` is rendered as an inline dropdown in the row. */
export const formatCadence = (cadence: Cadence, cadenceLang: CadenceLang): string => {
  if (cadence.kind !== 'per_operation' && cadence.kind !== 'time_by_material' && cadence.displayKey) {
    return cadenceLang[cadence.displayKey as keyof CadenceLang] ?? '';
  }

  switch (cadence.kind) {
    case 'condition':
      return cadenceLang.condition;
    case 'per_operation':
      return cadenceLang.each_operation;
    case 'time': {
      const plural = cadence.every > 1;
      const template = cadenceLang[`${cadence.unit}${plural ? 's' : ''}` as keyof CadenceLang] ?? '';

      return sprintf(template, cadence.every).trim();
    }
    case 'time_by_material':
      return cadenceLang.by_material;
    default:
      return '';
  }
};
