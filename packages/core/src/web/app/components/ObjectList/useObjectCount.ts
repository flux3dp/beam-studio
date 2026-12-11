import { useCallback } from 'react';

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

/** "1 object" / "3 objects" */
const useObjectCount = (): ((count: number) => string) => {
  const { object_list: t } = useI18n();

  return useCallback((count: number) => (count === 1 ? t.object_count_one : sprintf(t.object_count, { count })), [t]);
};

export default useObjectCount;
