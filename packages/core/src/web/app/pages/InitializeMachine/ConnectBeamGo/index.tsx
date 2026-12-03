import React from 'react';

import classNames from 'classnames';

import dialogCaller from '@core/app/actions/dialog-caller';
import testInfoStyles from '@core/app/components/settings/categories/Connection/TestInfo.module.scss';
import { getHomePage } from '@core/helpers/hashHelper';
import OutputError from '@core/helpers/output-error';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import SetupPageLayout from '../Components/SetupPageLayout';
import UsbConnectionImage from '../Components/UsbConnectionImage';
import styles from '../ConnectionPage.module.scss';
import hintStyles from '../ConnectMachineIp/components/Hint.module.scss';
import { finishWithDevice } from '../ConnectMachineIp/utils/finishWithDevice';

import type { BeamGoTest } from './useBeamGoConnectionTest';
import { isBeamGoTesting, useBeamGoConnectionTest } from './useBeamGoConnectionTest';

const OK = 'OK ✅';
const FAIL = 'Fail';

/** Status of each step: '' before it runs, then progress, OK or Fail. */
const getStatuses = (test: BeamGoTest): [string, string, string] => {
  switch (test.step) {
    case 'swiftray':
      return ['', '', ''];
    case 'discover':
      return [OK, `${test.countDown}s`, ''];
    case 'select':
      return [OK, OK, ''];
    case 'completed':
      return [OK, OK, OK];
    case 'failed':
      if (test.failure === 'swiftray') return [FAIL, '', ''];

      if (test.failure === 'not-found') return [OK, FAIL, ''];

      return [OK, OK, FAIL];
  }
};

const ConnectBeamGo = (): React.JSX.Element => {
  const { beamgo, initialize: tInit, topbar } = useI18n();
  const t = beamgo.connection;
  const { start, test } = useBeamGoConnectionTest();
  const [serviceStatus, deviceStatus, connectStatus] = getStatuses(test);
  const showDevice = test.step !== 'swiftray' && !(test.step === 'failed' && test.failure === 'swiftray');
  const showConnect =
    test.step === 'select' || test.step === 'completed' || (test.step === 'failed' && test.failure === 'connect');

  const onFinish = async () => {
    if (test.step !== 'completed') return;

    await finishWithDevice(test.device);
    dialogCaller.showLoadingWindow();
    window.location.hash = getHomePage();
    window.location.reload();
  };

  const nextButton = (() => {
    if (test.step === 'completed') {
      return { label: tInit.connect_machine_ip.finish_setting, onClick: onFinish, primary: true };
    }

    if (test.step === 'failed') return { label: tInit.retry, onClick: start, primary: true };

    return { disabled: isBeamGoTesting(test), label: tInit.next, onClick: () => {}, primary: true };
  })();

  return (
    <SetupPageLayout buttons={[{ label: tInit.back, onClick: () => window.history.back() }, nextButton]}>
      <UsbConnectionImage />
      <div className={styles.text}>
        <div className={styles.title}>{t.title}</div>
        <div className={classNames(styles.contents, styles.tutorial)}>
          <div>1. {t.step_power}</div>
          <div>2. {t.step_cable}</div>
        </div>
        <div className={testInfoStyles.container}>
          <div className={testInfoStyles.info} id="beamgo-service-info">{`${t.check_service}... ${serviceStatus}`}</div>
          {showDevice && (
            <div className={testInfoStyles.info} id="beamgo-device-info">{`${t.check_device}... ${deviceStatus}`}</div>
          )}
          {showConnect && (
            <div className={testInfoStyles.info} id="beamgo-connect-info">
              {`${tInit.connect_machine_ip.check_connection}... ${connectStatus}`}
            </div>
          )}
          {test.step === 'completed' && (
            <>
              <div
                className={testInfoStyles.info}
              >{`${tInit.connect_machine_ip.check_firmware}... ${test.device.version}`}</div>
              <div className={testInfoStyles.info}>{tInit.connect_machine_ip.succeeded_message}</div>
            </>
          )}
        </div>
        {test.step === 'failed' && (
          <div className={styles.contents} id="beamgo-failure">
            {test.failure === 'swiftray' && (
              <>
                <div>{t.failed_service}</div>
                {/* Restarting cannot fix a Swiftray that never starts, so give a way out to support. */}
                <div>{t.failed_service_persist}</div>
                <div>
                  <span className={hintStyles.link} id="beamgo-export-report" onClick={OutputError.downloadErrorLog}>
                    {t.export_report}
                  </span>
                  {' · '}
                  <span
                    className={hintStyles.link}
                    id="beamgo-contact-support"
                    onClick={() => browser.open(topbar.menu.link.contact_us)}
                  >
                    {t.contact_support}
                  </span>
                </div>
              </>
            )}
            {test.failure === 'connect' && <div>{t.failed_connect}</div>}
            {test.failure === 'not-found' && (
              <>
                <div>{t.failed_not_found}</div>
                <ul>
                  <li>{t.tip_power}</li>
                  <li>{t.tip_cable}</li>
                  <li>{t.tip_hub}</li>
                  <li>{t.tip_replug}</li>
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </SetupPageLayout>
  );
};

export default ConnectBeamGo;
