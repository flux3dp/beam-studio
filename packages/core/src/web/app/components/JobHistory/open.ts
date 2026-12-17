/**
 * Light entry points for the top bar, the Dashboard and the File menu: the dialogs and everything
 * they need (machine connection, storage) load on first use, not with the editor.
 */
import { getMachineKey } from '@core/helpers/job-history/format';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

type MachineRef = Pick<IDeviceInfo, 'name' | 'serial' | 'uuid'>;

/** The Dashboard open in this tab: its machine, and the two tabs job history brings forward */
export interface OpenDashboard {
  /** the machine's serial, else its UUID (`getMachineKey`) */
  key: string;
  /** the History tab: this machine's job history */
  showHistory: () => void;
  /** the Job tab, with the job the machine is on now */
  showRun: () => void;
}

let openDashboard: null | OpenDashboard = null;

/** Set by the Dashboard while it is open; the returned function clears it (if it is still that one) */
export const setOpenDashboard = (dashboard: OpenDashboard): (() => void) => {
  openDashboard = dashboard;

  return () => {
    if (openDashboard === dashboard) openDashboard = null;
  };
};

export const getOpenDashboard = (): null | OpenDashboard => openDashboard;

export const getOpenDashboardMachine = (): null | string => openDashboard?.key ?? null;

/**
 * File → Work Manager… (all machines) and Prepare Job File ▾ (the selected machine). One machine's
 * history, while that machine's Dashboard is open, is its History tab rather than a second list.
 */
export const openJobHistory = async (
  options: { machine?: MachineRef; tab?: 'history' | 'queue' } = {},
): Promise<void> => {
  if (options.tab !== 'queue' && options.machine && openDashboard?.key === getMachineKey(options.machine)) {
    openDashboard.showHistory();

    return;
  }

  const { showJobHistory } = await import('./show');

  showJobHistory(options);
};

export const RETENTION_SETTING_ID = 'set-job-history-limit';

/** Preferences › General, on the limit: where all of history is removed (set it to 0) */
export const openRetentionSetting = async (): Promise<void> => {
  // Preferences applies a lower limit through this folder: loaded on use, never a static cycle
  const [{ showSettingsModal }, { SettingCategory }] = await Promise.all([
    import('@core/app/components/settings/modal/SettingsModal'),
    import('@core/app/components/settings/modal/types'),
  ]);

  showSettingsModal(SettingCategory.GENERAL, `${RETENTION_SETTING_ID}-label`, undefined, {
    focusId: RETENTION_SETTING_ID,
  });
};

/** Resend last job…: the last dispatch to this machine */
export const openResendLastJob = async (device: MachineRef): Promise<void> => {
  const { showResendLastJob } = await import('./show');

  showResendLastJob(device);
};
