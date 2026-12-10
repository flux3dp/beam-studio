import { create } from 'zustand';

export interface StartupNotice {
  id: string;
  message: string;
  /** Present when the notice can be turned off for good ("Don't show again") */
  onDontShowAgain?: () => void;
}

interface StartupNoticeState {
  add: (notice: StartupNotice) => void;
  notices: StartupNotice[];
  remove: (id: string) => void;
}

/**
 * Information a first editor visit shows in the page instead of in a dialog, so that the only
 * prompt before the canvas is the existing consent question (e.g. the desktop OS compatibility
 * warning). Per renderer; a notice stays until dismissed.
 */
export const useStartupNoticeStore = create<StartupNoticeState>((set) => ({
  add: (notice) =>
    set(({ notices }) => ({ notices: [...notices.filter(({ id }) => id !== notice.id), notice] })),
  notices: [],
  remove: (id) => set(({ notices }) => ({ notices: notices.filter((notice) => notice.id !== id) })),
}));
