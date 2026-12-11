import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import type { ChecklistTask } from '@core/helpers/machineChecklist/types';

/**
 * What gets focus once the dialog has rendered: its heading, a row's own action, the status control a
 * row shows after its status changed (`<task>:status`, Already done or Mark as to do), Show steps
 * after the list collapsed, or the no-machine state's link to the first project guide
 */
export type FocusTarget = 'heading' | 'read-guide' | 'show-steps' | `${ChecklistTask}:status` | ChecklistTask;

/** A Done saved elsewhere (the first project guide) whose check lands with a flourish when its list is next shown */
export interface Landing {
  machineKey: string;
  task: ChecklistTask;
}

const initialState = {
  /** Polite live-region text for a change the user just caused */
  announcement: '',
  /** Whether a completed (collapsed) list has its rows shown again */
  expanded: false,
  focusTarget: 'heading' as FocusTarget | undefined,
  landing: undefined as Landing | undefined,
  /** The machine being read; undefined shows the "select a machine" state */
  machineKey: undefined as string | undefined,
  /**
   * Machines whose maintenance checklist was opened from here in this session: their row offers
   * "I've reviewed the checklist". Kept across closing and reopening the dialog, which is put away
   * while the maintenance checklist has focus.
   */
  reviewOffered: {} as Record<string, true>,
};

/**
 * State of the open checklist. Progress itself lives in `helpers/machineChecklist/progress`; this
 * only holds which machine is being read and the view around it.
 */
export const useMachineChecklistStore = create(
  combine(initialState, (set) => ({
    announce: (announcement: string) => set({ announcement }),
    /** The next showing of this machine's list lands the task's check (taken by that showing) */
    land: (landing: Landing | undefined) => set({ landing }),
    offerReview: (machineKey: string) =>
      set(({ reviewOffered }) => ({ reviewOffered: { ...reviewOffered, [machineKey]: true } })),
    /** Applies one dialog open: the store outlives the dialog, so everything but the review offers starts over */
    reset: (machineKey: string | undefined, focusTarget: FocusTarget = 'heading') =>
      set({ announcement: '', expanded: false, focusTarget, machineKey }),
    setExpanded: (expanded: boolean) => set({ expanded }),
    setFocusTarget: (focusTarget: FocusTarget | undefined) => set({ focusTarget }),
    setMachineKey: (machineKey: string | undefined) => set({ expanded: false, focusTarget: 'heading', machineKey }),
  })),
);
