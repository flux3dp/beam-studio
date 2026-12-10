import { create } from 'zustand';

interface SettingHelpState {
  /** The help that is open: only one row shows its help at a time */
  openId: null | string;
  /** Opened by click, tap, Enter or Space: stays until dismissed, not only while hovered or focused */
  pinned: boolean;
}

export const useSettingHelpStore = create<SettingHelpState>(() => ({ openId: null, pinned: false }));
