/**
 * Light entry points for the top bar, the Dashboard and the File menu: the dialogs and everything
 * they need (machine connection, storage) load on first use, not with the editor.
 */
import type { IDeviceInfo } from '@core/interfaces/IDevice';

type MachineRef = Pick<IDeviceInfo, 'name' | 'serial' | 'uuid'>;

/** The machine whose Dashboard is open in this tab (set by its job actions), if any */
let dashboardMachineKey: null | string = null;

export const setOpenDashboardMachine = (key: null | string): void => {
  dashboardMachineKey = key;
};

export const getOpenDashboardMachine = (): null | string => dashboardMachineKey;

/** File → Work Manager… (all machines); the Dashboard and Prepare Job File ▾ pass their machine */
export const openJobHistory = async (options: { machine?: MachineRef } = {}): Promise<void> => {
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
