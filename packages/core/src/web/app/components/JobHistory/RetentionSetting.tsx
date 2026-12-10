import React, { useEffect, useState } from 'react';

import { InputNumber } from 'antd';

import {
  getSettingDescriptionId,
  getSettingLabelId,
  SettingFormItem,
  useSettingStore,
} from '@core/app/components/settings/shared';
import isWeb from '@core/helpers/is-web';
import { formatBytes, formatCount } from '@core/helpers/job-history/format';
import { getStats } from '@core/helpers/job-history/repository';
import { clampRetention, MAX_RETENTION } from '@core/helpers/job-history/retention';
import { subscribeJobHistoryChanged } from '@core/helpers/job-history/sync';
import type { JobHistoryStats } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';

import { RETENTION_SETTING_ID } from './open';
import styles from './RetentionSetting.module.scss';

/**
 * Preferences › General: how many finished jobs this computer or browser keeps (0 turns history off).
 * Staged like every preference: Cancel discards it, Apply confirms what a lower limit removes.
 */
const RetentionSetting = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.job_history;
  const { getPreference, setPreference } = useSettingStore();
  const [stats, setStats] = useState<JobHistoryStats | null>(null);
  const rowId = `${RETENTION_SETTING_ID}-label`;

  useEffect(() => {
    let isActive = true;
    const load = () =>
      getStats()
        .then((next) => isActive && setStats(next))
        .catch(() => isActive && setStats(null));

    void load();

    const unsubscribe = subscribeJobHistoryChanged(() => void load());

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, []);

  const scope = isWeb() ? t.saved_browser : t.saved_computer;
  const description = stats
    ? [scope, formatCount(stats.finishedCount, 'job_count', lang), formatBytes(stats.bytes)].join(' · ')
    : scope;

  return (
    <SettingFormItem description={description} id={rowId} keepInlineOnMobile label={t.finished_jobs_to_keep}>
      <span className={styles.control} data-field-lines>
        <InputNumber
          aria-describedby={getSettingDescriptionId(rowId)}
          aria-labelledby={getSettingLabelId(rowId)}
          className={styles.input}
          id={RETENTION_SETTING_ID}
          max={MAX_RETENTION}
          min={0}
          onChange={(value) => {
            if (value !== null) setPreference('work_manager_max_files', clampRetention(value));
          }}
          precision={0}
          value={getPreference('work_manager_max_files')}
        />
        <span className={styles.range}>(0–{MAX_RETENTION})</span>
      </span>
    </SettingFormItem>
  );
};

export default RetentionSetting;
