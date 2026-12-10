import { create } from 'zustand';

// a press shorter than this still counts as the press that moved focus off the field
const PRESS_WINDOW_MS = 1000;

interface ApplyGuardState {
  /** when Apply was pressed, 0 when not */
  applyPressedAt: number;
  /** a field was corrected by the press on Apply: that click shows the correction instead of applying */
  blockNextApply: boolean;
  /** called by Apply when its click arrives; true when this click must not apply */
  consumeApplyClick: () => boolean;
  /** called by Apply on pointer down, before the focused field blurs */
  markApplyPressed: () => void;
  /** called by a field each time it corrects a typed value */
  reportCorrection: () => void;
  reset: () => void;
}

/**
 * A value corrected because the user pressed Apply (the press blurred the field) would otherwise be
 * saved without the user ever seeing the correction: that first Apply keeps Preferences open once.
 */
export const useApplyGuardStore = create<ApplyGuardState>((set, get) => ({
  applyPressedAt: 0,
  blockNextApply: false,
  consumeApplyClick: () => {
    const { blockNextApply } = get();

    set({ applyPressedAt: 0, blockNextApply: false });

    return blockNextApply;
  },
  markApplyPressed: () => set({ applyPressedAt: Date.now() }),
  reportCorrection: () => {
    const { applyPressedAt } = get();

    if (applyPressedAt && Date.now() - applyPressedAt < PRESS_WINDOW_MS) set({ blockNextApply: true });
  },
  reset: () => set({ applyPressedAt: 0, blockNextApply: false }),
}));
