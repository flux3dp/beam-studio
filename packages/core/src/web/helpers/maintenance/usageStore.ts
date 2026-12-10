import { create } from 'zustand';
import { combine } from 'zustand/middleware';

/** A run this tab started and saw complete, with what it made due. Lives only as long as the tab. */
export interface MaintenanceCompletion {
  /** Tasks this job made due ("Due after this job"). */
  crossedTaskIds: string[];
  /** Operating day of the completion, the unit of the once-a-day reminder. */
  day: string;
  /** Essential tasks overdue because of use, in checklist order: the reminder card lists these. */
  eligibleTaskIds: string[];
  machineKey: string;
  /** Reminders were on when the job completed; turning them on later applies to later jobs only. */
  remind: boolean;
  runId: string;
  /** The machine's operating zone, in which `day` was counted. */
  timeZone?: string;
}

const initialState = {
  /** The latest committed completion per machine key. A new run of that machine clears it. */
  completions: {} as Record<string, MaintenanceCompletion>,
  /** Machine keys whose last usage write failed; cleared by the next successful one. */
  saveErrors: {} as Record<string, true>,
};

/** Tab-local state of the usage counter that the Dashboard and the checklist render. */
export const useMaintenanceUsageStore = create(
  combine(initialState, (set) => ({
    clearCompletion: (machineKey: string) =>
      set((state) => {
        if (!state.completions[machineKey]) return state;

        const { [machineKey]: _, ...completions } = state.completions;

        return { completions };
      }),
    setCompletion: (completion: MaintenanceCompletion) =>
      set((state) => ({ completions: { ...state.completions, [completion.machineKey]: completion } })),
    setSaveError: (machineKey: string, failed: boolean) =>
      set((state) => {
        if (Boolean(state.saveErrors[machineKey]) === failed) return state;

        const { [machineKey]: _, ...saveErrors } = state.saveErrors;

        return { saveErrors: failed ? { ...saveErrors, [machineKey]: true as const } : saveErrors };
      }),
  })),
);
