import type { ReactNode } from 'react';
import React, { useMemo } from 'react';

import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, LoadingOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { TestState } from '@core/app/constants/connection-test';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import styles from './TestInfo.module.scss';

interface Props {
  connectionCountDown: number;
  firmwareVersion?: string;
  /** The camera check has been running for a while; say that it does not block finishing. */
  isCameraSlow?: boolean;
  /** Tested over USB. Read from the setup URL when not given (the editor's setup dialog has none). */
  isUsb?: boolean;
  /** Model being set up. Read from the setup URL when not given. */
  model?: string;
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
  /** The detail changes all the time (a countdown): keep it out of what is announced */
  isDetailQuiet?: boolean;
  label: string;
  /** Says in words what the green icon shows */
  passedText: string;
  status: RowStatus;
}

// A changed row is announced as a whole ("Checking camera, Passed"), not as the changed word alone
const Row = ({ detail, id, isDetailQuiet, label, passedText, status }: RowProps): React.JSX.Element => (
  <li aria-atomic className={classNames(styles.info, styles[status])} id={id}>
    <span aria-hidden className={styles.icon}>
      {statusIcons[status]}
    </span>
    <span className={styles.text}>
      <span className={styles.label}>{label}</span>
      {status === 'ok' && <span className={styles['visually-hidden']}>{passedText}</span>}
      {detail && (
        <span aria-hidden={isDetailQuiet || undefined} className={styles.detail}>
          {detail}
        </span>
      )}
    </span>
  </li>
);

const TestInfo = ({
  connectionCountDown,
  firmwareVersion = '',
  isCameraSlow,
  isUsb: isUsbProp,
  model: modelProp,
  testState,
}: Props): React.JSX.Element => {
  const tConnect = useI18n().initialize.connect_machine_ip;
  const { isUsb, model } = useMemo(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');

    return { isUsb: isUsbProp ?? params.get('usb') === '1', model: modelProp ?? (params.get('model') || '') };
  }, [isUsbProp, modelProp]);

  const isPromark = promarkModels.has(model);
  // A browser cannot ping: its check passes for any address that fails fast, including one with nothing
  // behind it. So on web the address is never shown as verified, only as unreachable when it timed out,
  // and the machine row covers the whole wait.
  const canVerifyIp = !isWeb() || isPromark;
  const isIpUnreachable = testState === TestState.IP_UNREACHABLE;
  // A badly formatted IP is reported next to the input; nothing was tested yet
  const showIpTest = canVerifyIp ? testState >= TestState.IP_TESTING : isIpUnreachable;
  const showConnectionTest = canVerifyIp
    ? testState >= TestState.CONNECTION_TESTING
    : testState >= TestState.IP_TESTING && !isIpUnreachable;
  const showCameraTest = testState >= TestState.CAMERA_TESTING;
  const passedText = tConnect.status_passed;

  const ipLabel = match({ isPromark, isUsb })
    .with({ isPromark: true }, () => tConnect.check_swiftray_connection)
    .with({ isUsb: true }, () => tConnect.check_usb_connection)
    .otherwise(() => tConnect.check_ip);
  const unreachableText = match({ isPromark, isUsb })
    .with({ isPromark: true }, () => tConnect.check_swiftray_connection_unreachable)
    .with({ isUsb: true }, () => tConnect.usb_not_found)
    .otherwise(() => tConnect.unreachable);

  const ipRow = match(testState)
    .with(TestState.IP_TESTING, () => ({ status: 'running' as const }))
    .with(TestState.IP_UNREACHABLE, () => ({ detail: unreachableText, status: 'failed' as const }))
    .otherwise(() => ({ status: 'ok' as const }));

  const connectionRow = match(testState)
    .with(TestState.IP_TESTING, () => ({ status: 'running' as const }))
    .with(TestState.CONNECTION_TESTING, () => ({
      detail: sprintf(tConnect.seconds_left, connectionCountDown),
      isDetailQuiet: true,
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
    <div aria-live="polite">
      <ul className={styles.container}>
        {showIpTest && <Row id="ip-test-info" label={ipLabel} passedText={passedText} {...ipRow} />}
        {showConnectionTest && (
          <Row id="machine-test-info" label={tConnect.check_connection} passedText={passedText} {...connectionRow} />
        )}
        {showCameraTest && (
          <Row detail={firmwareVersion} label={tConnect.check_firmware} passedText={passedText} status="ok" />
        )}
        {showCameraTest && <Row label={tConnect.check_camera} passedText={passedText} {...cameraRow} />}
      </ul>
    </div>
  );
};

export default TestInfo;
