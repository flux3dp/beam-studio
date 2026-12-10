import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import { evictFinished } from './repository';
import { notifyJobHistoryChanged } from './sync';

export const DEFAULT_RETENTION = 30;
export const MAX_RETENTION = 1000;

export const clampRetention = (value: unknown): number => {
  const number = Math.round(Number(value));

  if (!Number.isFinite(number)) return DEFAULT_RETENTION;

  return Math.min(MAX_RETENTION, Math.max(0, number));
};

/** One limit across machines for finished runs (unknown outcomes included); 0 turns history off */
export const getRetentionLimit = (): number =>
  clampRetention(useGlobalPreferenceStore.getState().work_manager_max_files ?? DEFAULT_RETENTION);

/** The rolling cap after a run finishes: oldest finished runs go without asking */
export const applyRollingCap = async (): Promise<void> => {
  try {
    const evicted = await evictFinished(getRetentionLimit());

    if (evicted.length > 0) notifyJobHistoryChanged();
  } catch (error) {
    console.warn('Failed to trim job history', error);
  }
};
