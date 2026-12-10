import { getApplicableTasks } from '@core/helpers/machineChecklist/applicability';
import { resolveKey } from '@core/helpers/machineChecklist/progress';
import type {
  ChecklistTask,
  MachineOnboardingData,
  TaskDecision,
  TaskStatus,
} from '@core/helpers/machineChecklist/types';

export interface ChecklistRow {
  status: TaskStatus;
  task: ChecklistTask;
  /** The decision is kept for this session only */
  unsaved: boolean;
}

/**
 * The applicable rows of a machine with the decision in effect for each: this session's unsaved one
 * first, else the stored one, else To do. Rows of unsupported tasks are not listed, so they are not
 * counted either; their stored decisions stay untouched.
 */
export const getChecklistRows = (
  machineKey: string,
  model: string | undefined,
  data: MachineOnboardingData,
  unsaved: Record<string, Partial<Record<ChecklistTask, TaskDecision>>>,
): ChecklistRow[] => {
  const key = resolveKey(machineKey, data);

  return getApplicableTasks(model).map((task) => {
    const pending = unsaved[key]?.[task];

    return { status: (pending ?? data.machines[key]?.tasks[task])?.status ?? 'todo', task, unsaved: Boolean(pending) };
  });
};

export const countRows = (rows: ChecklistRow[]): { done: number; skipped: number } => ({
  done: rows.filter(({ status }) => status === 'done').length,
  skipped: rows.filter(({ status }) => status === 'skipped').length,
});
