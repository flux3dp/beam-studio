import React, { lazy, Suspense } from 'react';

import { Spin } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from './DashboardHistoryTab.module.scss';

// the list and what it opens (Details, resend) load with the tab, not with the editor
const JobHistoryPanel = lazy(() => import('./JobHistoryPanel'));

interface DashboardHistoryTabProps {
  machine: { key: string; name: string };
}

/** The Dashboard's History tab: its machine's job history, the same list as File → Work Manager… */
const DashboardHistoryTab = ({ machine }: DashboardHistoryTabProps): React.JSX.Element => {
  const lang = useI18n();

  return (
    <Suspense
      fallback={
        <div className={styles.loading} role="status">
          <Spin size="small" />
          {lang.job_history.loading_history}
        </div>
      }
    >
      <JobHistoryPanel dashboardMachine={machine} />
    </Suspense>
  );
};

export default DashboardHistoryTab;
