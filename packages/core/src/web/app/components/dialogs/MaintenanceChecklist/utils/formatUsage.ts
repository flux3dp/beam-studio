import dayjs from 'dayjs';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { toBcp47 } from '@core/helpers/locale-codes';
import type { DueReason } from '@core/helpers/maintenance/dueStatus';
import type { MachineUsage } from '@core/helpers/maintenance/records';
import type { ILang } from '@core/interfaces/ILang';

import { formatShortDate } from './formatShortDate';

const formatNumber = (value: number, maximumFractionDigits = 0): string => {
  try {
    return new Intl.NumberFormat(toBcp47(), { maximumFractionDigits }).format(value);
  } catch {
    return String(Number(value.toFixed(maximumFractionDigits)));
  }
};

/** Observed running time in the Dashboard's units of the active language: '15 m', '1 h 5 m', '40 s'. */
export const formatRunningTime = (seconds: number, monitorLang: ILang['monitor']): string => {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (hours > 0) return `${formatNumber(hours)} ${monitorLang.hour} ${minutes} ${monitorLang.minute}`;

  if (minutes > 0) return `${minutes} ${monitorLang.minute}`;

  return `${total} ${monitorLang.second}`;
};

/** The three observed totals of a machine, e.g. '3 completed jobs · 1 operating day · 15 m running'. */
export const formatUsageTotals = (usage: MachineUsage, lang: ILang): string => {
  const t = lang.maintenance_usage;

  return [
    sprintf(usage.completedJobs === 1 ? t.completed_job : t.completed_jobs, formatNumber(usage.completedJobs)),
    sprintf(usage.operatingDays === 1 ? t.operating_day : t.operating_days, formatNumber(usage.operatingDays)),
    sprintf(t.running, formatRunningTime(usage.runningSeconds, lang.monitor)),
  ].join(' · ');
};

/** One due reason as text; '' when it has nothing to say (a usage row without a known date). */
export const formatDueReason = (reason: DueReason, t: ILang['maintenance_usage']): string =>
  match(reason)
    .with({ kind: 'after_next_job' }, () => t.due_after_next_job)
    .with({ kind: 'date' }, ({ at }) => sprintf(t.due_by, formatShortDate(at)))
    .with({ kind: 'due_since' }, ({ at }) => (at ? sprintf(t.due_since, formatShortDate(dayjs(at))) : ''))
    .with({ kind: 'hours' }, ({ limitSeconds }) => sprintf(t.due_after_hours, formatNumber(limitSeconds / 3600, 1)))
    .with({ kind: 'legacy_review' }, () => t.legacy_review)
    .exhaustive();

/** Every reason of a task, in order (hours first), joined for one line. */
export const formatDueReasons = (reasons: DueReason[], t: ILang['maintenance_usage']): string =>
  reasons
    .map((reason) => formatDueReason(reason, t))
    .filter(Boolean)
    .join(' · ');
