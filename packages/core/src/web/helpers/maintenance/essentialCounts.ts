import type { MaintenanceSchedule, MaintenanceTask, MaterialKey } from '@core/app/constants/maintenance';

import { evaluateTask, isUsageTriggered, statusOf } from './dueStatus';
import type { MachineMaintenanceRecord } from './records';

export interface EssentialCounts {
  allOk: boolean;
  ok: number;
  /** Strictly `overdue` — a never-serviced essential is `never`, not overdue, so it isn't counted. */
  overdue: number;
  total: number;
}

/** Essential-task health for a machine: how many essential tasks are currently OK / overdue. */
export const essentialCounts = (
  schedule: MaintenanceSchedule,
  record: MachineMaintenanceRecord | undefined,
  material: MaterialKey,
): EssentialCounts => {
  const statuses = schedule.tasks
    .filter((task) => task.essential)
    .map((task) => statusOf(record?.tasks[task.id], task, material, record?.usage));
  const ok = statuses.filter((status) => status === 'ok').length;

  return {
    allOk: statuses.length > 0 && ok === statuses.length,
    ok,
    overdue: statuses.filter((status) => status === 'overdue').length,
    total: statuses.length,
  };
};

/**
 * Essential tasks overdue because of observed use, in checklist order (area, then catalog order).
 * Calendar-only deadlines and migrated warnings stay in the checklist and the badge only (PRD §7.1).
 */
export const usageTriggeredEssentials = (
  schedule: MaintenanceSchedule,
  record: MachineMaintenanceRecord | undefined,
  material: MaterialKey,
): MaintenanceTask[] =>
  schedule.areaOrder.flatMap((area) =>
    schedule.tasks.filter(
      (task) =>
        task.area === area &&
        task.essential &&
        isUsageTriggered(evaluateTask(record?.tasks[task.id], task, material, record?.usage)),
    ),
  );

/**
 * Whether any task of this machine has ever been marked (done, checked, pass or fail) on this computer.
 * Observed usage alone does not count: it is recorded by running jobs, not by the user.
 */
export const hasTaskRecords = (record: MachineMaintenanceRecord | undefined): boolean =>
  Object.values(record?.tasks ?? {}).some((task) => Boolean(task?.lastDoneAt));
