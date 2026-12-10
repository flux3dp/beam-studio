import React, { useEffect } from 'react';

import { HistoryOutlined, RedoOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './DashboardJobActions.module.scss';
import { openJobHistory, openResendLastJob, setOpenDashboardMachine } from './open';

interface DashboardJobActionsProps {
  device: IDeviceInfo;
}

/**
 * The Dashboard's machine actions for job history, shown whatever its Job tab holds. A resend started
 * from here keeps running in this Dashboard.
 */
const DashboardJobActions = ({ device }: DashboardJobActionsProps): React.JSX.Element => {
  const lang = useI18n();

  useEffect(() => {
    // the key job history uses for a physical machine: its serial, else its UUID
    setOpenDashboardMachine(device.serial || device.uuid);

    return () => setOpenDashboardMachine(null);
  }, [device]);

  return (
    <div className={styles.actions}>
      <Button icon={<RedoOutlined />} onClick={() => void openResendLastJob(device)} size="small">
        {lang.job_history.resend_last_job}
      </Button>
      <Button icon={<HistoryOutlined />} onClick={() => void openJobHistory({ machine: device })} size="small">
        {lang.job_history.job_history}
      </Button>
    </div>
  );
};

export default DashboardJobActions;
