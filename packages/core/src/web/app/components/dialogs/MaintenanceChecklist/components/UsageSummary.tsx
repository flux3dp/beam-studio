import React from 'react';

import dayjs from 'dayjs';
import { sprintf } from 'sprintf-js';

import isWeb from '@core/helpers/is-web';
import { useMaintenanceUsageStore } from '@core/helpers/maintenance/usageStore';
import useI18n from '@core/helpers/useI18n';

import { useMaintenanceData } from '../useMaintenanceData';
import { formatShortDate, formatUsageTotals, isBareModelKey } from '../utils';

import styles from './UsageSummary.module.scss';

/**
 * What this computer has observed of the selected machine (Phase 2 PRD §7.2): since when, completed
 * jobs, operating days and running time — read from the stored record, so it stays readable offline.
 * A bare model has no physical machine to observe and gets the connection hint instead.
 */
const UsageSummary = (): null | React.JSX.Element => {
  const lang = useI18n();
  const t = lang.maintenance_usage;
  const { record, selection } = useMaintenanceData();
  const saveFailed = useMaintenanceUsageStore((state) => Boolean(selection && state.saveErrors[selection.key]));

  if (!selection) return null;

  if (isBareModelKey(selection.key)) {
    return (
      <div className={styles.summary}>
        <div className={styles.note}>{t.connect_to_track}</div>
      </div>
    );
  }

  const usage = record?.usage;
  const observed = isWeb() ? t.observed_browser : t.observed_computer;
  // never "0 hours": a machine with nothing observed is not a machine with no use
  const hasObservations = Boolean(usage && (usage.completedJobs > 0 || usage.runningSeconds > 0));

  return (
    <div className={styles.summary}>
      <div className={styles.source}>
        {usage ? `${observed} · ${sprintf(t.since, formatShortDate(dayjs(usage.trackingSince)))}` : observed}
      </div>
      <div className={styles.totals}>{hasObservations ? formatUsageTotals(usage!, lang) : t.no_jobs}</div>
      {usage?.partial && <div className={styles.note}>{t.partial_coverage}</div>}
      {saveFailed && (
        <div className={styles.error} role="alert">
          {t.save_failed}
        </div>
      )}
    </div>
  );
};

export default UsageSummary;
