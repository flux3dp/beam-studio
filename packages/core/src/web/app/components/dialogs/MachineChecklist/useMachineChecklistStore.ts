import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import type { ChecklistTask } from '@core/helpers/machineChecklist/types';

export type ChecklistView = 'list' | 'test-steps';

/**
 * What gets focus once the dialog has rendered: its heading, a row's own action, the status control a
 * row shows after its status changed (`<task>:status`, Already done or Mark as to do), Show steps
 * after the list collapsed, the heading of the test-engraving steps, or the no-machine state's link to
 * the first project guide
 */
export type FocusTarget =
  | 'heading'
  | 'read-guide'
  | 'show-steps'
  | 'test-steps'
  | `${ChecklistTask}:status`
  | ChecklistTask;

const initialState = {
  /** Polite live-region text for a change the user just caused */
  announcement: '',
  /** Whether a completed (collapsed) list has its rows shown again */
  expanded: false,
  focusTarget: 'heading' as FocusTarget | undefined,
  /** The machine being read; undefined shows the "select a machine" state */
  machineKey: undefined as string | undefined,
  /**
   * Machines whose maintenance checklist was opened from here in this session: their row offers
   * "I've reviewed the checklist". Kept across closing and reopening the dialog, which is put away
   * while the maintenance checklist has focus.
   */
  reviewOffered: {} as Record<string, true>,
  view: 'list' as ChecklistView,
};

/**
 * State of the open checklist. Progress itself lives in `helpers/machineChecklist/progress`; this
 * only holds which machine is being read and the view around it.
 */
export const useMachineChecklistStore = create(
  combine(initialState, (set) => ({
    announce: (announcement: string) => set({ announcement }),
    offerReview: (machineKey: string) =>
      set(({ reviewOffered }) => ({ reviewOffered: { ...reviewOffered, [machineKey]: true } })),
    /** Applies one dialog open: the store outlives the dialog, so everything but the review offers starts over */
    reset: (machineKey: string | undefined, focusTarget: FocusTarget = 'heading') =>
      set({ announcement: '', expanded: false, focusTarget, machineKey, view: 'list' }),
    setExpanded: (expanded: boolean) => set({ expanded }),
    setFocusTarget: (focusTarget: FocusTarget | undefined) => set({ focusTarget }),
    setMachineKey: (machineKey: string | undefined) =>
      set({ expanded: false, focusTarget: 'heading', machineKey, view: 'list' }),
    setView: (view: ChecklistView, focusTarget?: FocusTarget) => set({ focusTarget, view }),
  })),
);
