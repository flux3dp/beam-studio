import type { ReactNode } from 'react';
import React, { useMemo } from 'react';

import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, LoadingOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { TestState } from '@core/app/constants/connection-test';
import useI18n from '@core/helpers/useI18n';

import styles from './TestInfo.module.scss';

interface Props {
  connectionCountDown: number;
  firmwareVersion?: string;
  /** The camera check has been running for a while; say that it does not block finishing. */
  isCameraSlow?: boolean;
  testState: TestState;
}

type RowStatus = 'failed' | 'ok' | 'running' | 'warning';

const statusIcons: Record<RowStatus, ReactNode> = {
  failed: <CloseCircleFilled />,
  ok: <CheckCircleFilled />,
  running: <LoadingOutlined spin />,
  warning: <ExclamationCircleFilled />,
};

interface RowProps {
  detail?: string;
  id?: string;
  label: string;
  status: RowStatus;
}

const Row = ({ detail, id, label, status }: RowProps): React.JSX.Element => (
  <li className={classNames(styles.info, styles[status])} id={id}>
    <span aria-hidden className={styles.icon}>
      {statusIcons[status]}
    </span>
    <span className={styles.label}>{label}</span>
    {detail && <span className={styles.detail}>{detail}</span>}
  </li>
);

const TestInfo = ({ connectionCountDown, firmwareVersion = '', isCameraSlow, testState }: Props): React.JSX.Element => {
  const tConnect = useI18n().initialize.connect_machine_ip;
  const model = useMemo(() => {
    const queryString = window.location.hash.split('?')[1] || '';

    return new URLSearchParams(queryString).get('model') || '';
  }, []);

  const isPromark = promarkModels.has(model);
  // A badly formatted IP is reported next to the input; nothing was tested yet
  const showIpTest = testState >= TestState.IP_TESTING;
  const showConnectionTest = testState >= TestState.CONNECTION_TESTING;
  const showCameraTest = testState >= TestState.CAMERA_TESTING;

  const ipRow = match(testState)
    .with(TestState.IP_TESTING, () => ({ status: 'running' as const }))
    .with(TestState.IP_UNREACHABLE, () => ({
      detail: isPromark ? tConnect.check_swiftray_connection_unreachable : tConnect.unreachable,
      status: 'failed' as const,
    }))
    .otherwise(() => ({ status: 'ok' as const }));

  const connectionRow = match(testState)
    .with(TestState.CONNECTION_TESTING, () => ({
      detail: sprintf(tConnect.seconds_left, connectionCountDown),
      status: 'running' as const,
    }))
    .with(TestState.CONNECTION_TEST_FAILED, () => ({ detail: tConnect.status_failed, status: 'failed' as const }))
    .otherwise(() => ({ status: 'ok' as const }));

  // The camera is optional: its failure is a warning, not a failed setup
  const cameraRow = match(testState)
    .with(TestState.TEST_COMPLETED, () => ({ status: 'ok' as const }))
    .with(TestState.CAMERA_TEST_FAILED, () => ({ detail: tConnect.camera_check_later, status: 'warning' as const }))
    .otherwise(() => ({
      detail: isCameraSlow ? tConnect.camera_check_slow : undefined,
      status: 'running' as const,
    }));

  return (
    <div aria-live="polite" role="status">
      <ul className={styles.container}>
        {showIpTest && (
          <Row
            id="ip-test-info"
            label={isPromark ? tConnect.check_swiftray_connection : tConnect.check_ip}
            {...ipRow}
          />
        )}
        {showConnectionTest && <Row id="machine-test-info" label={tConnect.check_connection} {...connectionRow} />}
        {showCameraTest && <Row detail={firmwareVersion} label={tConnect.check_firmware} status="ok" />}
        {showCameraTest && <Row label={tConnect.check_camera} {...cameraRow} />}
      </ul>
    </div>
  );
};

export default TestInfo;
