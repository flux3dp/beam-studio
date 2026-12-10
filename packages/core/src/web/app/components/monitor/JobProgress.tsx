import React, { use, useLayoutEffect, useRef } from 'react';

import { CheckCircleFilled, ExclamationCircleFilled } from '@ant-design/icons';
import classNames from 'classnames';

import DeviceConstants from '@core/app/constants/device-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { getMachineStatusColor } from '@core/helpers/device/machineStatus';

import styles from './MonitorTask.module.scss';

const { ABORTED, COMPLETED, IDLE, RECONNECTING, RUNNING } = DeviceConstants.status;

const JobProgress = ({ hideReport }: { hideReport: boolean }): React.JSX.Element => {
  const { isConnectionLost, report, uploadProgress } = use(MonitorContext);
  const lastPercent = useRef<number | undefined>(undefined);
  const uploading = uploadProgress != null && Number.isFinite(uploadProgress);
  const showReport = !uploading && !hideReport && report?.st_id !== IDLE;
  const completed = showReport && report?.st_id === COMPLETED;
  const aborted = showReport && report?.st_id === ABORTED;
  const disconnected = isConnectionLost || (!uploading && report?.st_id === RECONNECTING);
  const getPercent = () => {
    if (uploading) return Math.min(100, Math.max(0, uploadProgress));

    if (completed) return 100;

    if (showReport && Number.isFinite(report?.prog) && report.prog >= 0 && report.prog <= 1) {
      const reported = Math.trunc(Number((report.prog * 100).toFixed(1)));

      return report.st_id === RUNNING ? Math.min(reported, 99) : reported;
    }

    return undefined;
  };
  const percent = isConnectionLost ? (lastPercent.current ?? getPercent()) : getPercent();
  const session = report?.session;
  const previousSession = useRef(session);

  useLayoutEffect(() => {
    if (isConnectionLost) return;

    if (previousSession.current !== session || report?.st_id === IDLE) lastPercent.current = undefined;

    if (percent !== undefined) lastPercent.current = percent;

    previousSession.current = session;
  }, [isConnectionLost, percent, report?.st_id, session]);

  const live =
    !disconnected &&
    percent !== undefined &&
    percent < 100 &&
    (uploading || (report?.st_id === RUNNING && report.prog < 1));
  const indicator = () => {
    if (!disconnected && completed) return <CheckCircleFilled />;

    if (!disconnected && aborted) return <ExclamationCircleFilled />;

    return percent === undefined ? null : <span>{percent}%</span>;
  };
  const color = uploading ? 'blue' : getMachineStatusColor(report?.st_id);

  return (
    <div
      aria-label={report?.st_label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      className={classNames(styles.meter, {
        [styles.aborted]: !disconnected && !completed && color === 'orange',
        [styles.alarm]: !disconnected && color === 'red',
        [styles.completed]: !disconnected && completed,
        [styles.disconnected]: disconnected,
        [styles.live]: live,
      })}
      role="progressbar"
    >
      <span className={styles.track}>
        <span className={styles.fill} style={{ width: `${percent ?? 0}%` }} />
      </span>
      <span className={styles.indicator}>{indicator()}</span>
    </div>
  );
};

export default JobProgress;
