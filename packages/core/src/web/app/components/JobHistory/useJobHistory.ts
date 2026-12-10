import { useEffect } from 'react';

import { useShallow } from 'zustand/react/shallow';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { clampRetention, DEFAULT_RETENTION } from '@core/helpers/job-history/retention';
import { useJobHistoryStore } from '@core/helpers/job-history/useJobHistoryStore';

/** The shared job history of every tab; reads it when a view first needs it */
const useJobHistory = () => {
  const state = useJobHistoryStore(
    useShallow(({ loadState, pointers, records, refresh, revision }) => ({
      loadState,
      pointers,
      records,
      refresh,
      revision,
    })),
  );
  const limit = clampRetention(useGlobalPreferenceStore((s) => s.work_manager_max_files) ?? DEFAULT_RETENTION);

  useEffect(() => {
    void useJobHistoryStore.getState().refresh();
  }, []);

  return { ...state, historyOff: limit <= 0, limit };
};

export default useJobHistory;
