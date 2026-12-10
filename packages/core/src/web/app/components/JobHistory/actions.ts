import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';
import { formatNumber, getDisplayName } from '@core/helpers/job-history/format';
import { countEvictable, deleteRecords, evictFinished, getRecord } from '@core/helpers/job-history/repository';
import { clampRetention, getRetentionLimit } from '@core/helpers/job-history/retention';
import { notifyJobHistoryChanged } from '@core/helpers/job-history/sync';
import type { JobRecord } from '@core/helpers/job-history/types';

import { confirmJobHistoryDelete } from './confirmJobHistoryDelete';

/** Delete from history…: the record and the files no other run uses; resolves true when deleted */
export const deleteJobWithConfirm = async (record: JobRecord): Promise<boolean> => {
  const name = getDisplayName(record.name);
  const confirmed = await confirmJobHistoryDelete(async () =>
    (await getRecord(record.id)) ? sprintf(i18n.lang.job_history.confirm_delete_one, name) : null,
  );

  if (!confirmed) return false;

  await deleteRecords([record.id]);
  notifyJobHistoryChanged();

  return true;
};

/**
 * Preferences Apply with a lower limit: the finished jobs it removes are named and confirmed first.
 * Resolves true when Apply may go on (nothing to remove, or Delete chosen and done), false on Cancel.
 */
export const confirmRetentionChange = async (stagedLimit: unknown): Promise<boolean> => {
  const limit = clampRetention(stagedLimit);

  if (limit >= getRetentionLimit()) return true;

  let count: number;

  try {
    count = await countEvictable(limit);
  } catch (error) {
    // no readable history: nothing to remove here, the limit still applies
    console.warn('Failed to count the finished jobs to remove', error);

    return true;
  }

  if (count > 0) {
    const confirmed = await confirmJobHistoryDelete(async () => {
      // recounted whenever another tab changes history while the question is open
      const current = await countEvictable(limit);

      return current > 0 ? sprintf(i18n.lang.job_history.confirm_delete_many, formatNumber(current)) : null;
    });

    if (!confirmed) {
      // another tab may have removed them meanwhile: then the question closed itself
      if ((await countEvictable(limit)) > 0) return false;
    }
  }

  // this tab evicts; the others only refresh when the preference reaches them
  try {
    await evictFinished(limit);
    notifyJobHistoryChanged();
  } catch (error) {
    // the limit still applies: the next finished run trims to it
    console.error('Failed to remove finished jobs', error);
  }

  return true;
};
