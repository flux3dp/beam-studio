import type { KeyboardEventHandler } from 'react';
import React, { useEffect, useMemo, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { adorModels, nxModels } from '@core/app/actions/beambox/constant';
import { registerConnectionIssueGuide } from '@core/app/components/dialogs/ConnectionIssueGuide';
import TestInfo from '@core/app/components/settings/categories/Connection/TestInfo';
import { isTesting, TestState } from '@core/app/constants/connection-test';
import { normalizeIpInput } from '@core/helpers/check-ip-format';
import useI18n from '@core/helpers/useI18n';
import os from '@core/implementations/os';

import PanelImage, {
  adorIpHint,
  adorIpWiredHint,
  defaultIpHint,
  defaultIpWiredHint,
  nxIpHint,
} from '../Components/PanelImage';
import SetupPageLayout from '../Components/SetupPageLayout';
import UsbConnectionImage from '../Components/UsbConnectionImage';
import styles from '../ConnectionPage.module.scss';
import { backToGuide } from '../utils/navigation';

import AccountCard from './components/AccountCard';
import HelpCard from './components/HelpCard';
import Hint from './components/Hint';
import useNextButtonConfig from './components/useNextButtonConfig';
import { useConnectionTest } from './hooks/useConnectionTest';

const ConnectMachineIp = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.initialize.connect_machine_ip;
  const [ipValue, setIpValue] = useState('');
  const { isAdor, isNx, isUsb, isWired, model, via } = useMemo(() => {
    const queryString = window.location.hash.split('?')[1] || '';
    const urlParams = new URLSearchParams(queryString);
    const modelValue = urlParams.get('model')!;

    return {
      isAdor: adorModels.has(modelValue),
      isNx: nxModels.has(modelValue),
      isUsb: urlParams.get('usb') === '1',
      isWired: urlParams.get('wired') === '1',
      model: modelValue,
      via: urlParams.get('via'),
    };
  }, []);
  const { handleStartTest, isPromark, onFinish, state } = useConnectionTest(model, isUsb, ipValue, setIpValue);
  const { countDownDisplay, device, isCameraSlow, testState } = state;
  // The format error is about the value that was tested; it goes away as soon as that value is edited
  const [testedIp, setTestedIp] = useState('');
  const startTest = () => {
    setTestedIp(ipValue);
    handleStartTest();
  };
  const nextButton = useNextButtonConfig({
    canStart: isUsb || ipValue !== '',
    handleStartTest: startTest,
    isPromark,
    onFinish,
    testState,
  });

  // The machine answered: what is left (the camera) is optional
  const isConnected = testState >= TestState.CAMERA_TESTING;
  const isFormatError = testState === TestState.IP_FORMAT_ERROR && testedIp === ipValue;
  const isConnectionFailed = [TestState.CONNECTION_TEST_FAILED, TestState.IP_UNREACHABLE].includes(testState);
  const isBusy = isTesting(testState) && !isConnected;

  // The phone hotspot test in the help card is normally registered by the editor, which has not loaded yet
  useEffect(() => registerConnectionIssueGuide(), []);

  const hint = useMemo(() => {
    if (isAdor) return isWired ? adorIpWiredHint : adorIpHint;

    if (isNx) return nxIpHint;

    return isWired ? defaultIpWiredHint : defaultIpHint;
  }, [isAdor, isNx, isWired]);

  const imageSrc = useMemo(() => {
    if (isAdor) return 'core-img/init-panel/ador-ip.jpg';

    if (isNx) return `core-img/init-panel/beambox-2-ip-${isWired ? 'wired' : 'wireless'}.png`;

    return `img/init-panel/network-panel-${isWired ? 'wired' : 'wireless'}.jpg`;
  }, [isAdor, isNx, isWired]);

  // Enter does what the main button currently does: test first, finish once connected
  const handleInputKeyDown: KeyboardEventHandler = ({ key }) => {
    if (key === 'Enter' && !nextButton.disabled) nextButton.onClick();
  };

  const title = (() => {
    if (isConnected && device) return sprintf(t.connected_to, device.name);

    return isUsb ? t.check_usb : t.enter_ip;
  })();

  return (
    <SetupPageLayout
      buttons={[nextButton]}
      onBack={() => backToGuide(model, via)}
      // Once the machine is found, the only sensible way forward is to finish
      showExit={!isConnected}
      step={isConnected ? 'done' : 'connect'}
    >
      {isUsb ? <UsbConnectionImage /> : <PanelImage hint={hint} landscape={isAdor} src={imageSrc} />}
      <div className={classNames(styles.text, { [styles.ador]: isAdor })}>
        <h1 className={styles.title}>{title}</h1>
        {!isUsb && (
          <>
            {!isConnected && <p className={styles.lead}>{t.ip_location_hint}</p>}
            <input
              aria-describedby={isFormatError ? 'ip-input-error' : undefined}
              aria-invalid={isFormatError}
              aria-label={t.enter_ip}
              autoFocus
              className={classNames(styles.input, { [styles.invalid]: isFormatError })}
              id="ip-input"
              inputMode="decimal"
              onChange={(e) => setIpValue(normalizeIpInput(e.currentTarget.value))}
              onKeyDown={(e) => {
                e.stopPropagation();
                handleInputKeyDown(e);
              }}
              placeholder={t.ip_placeholder}
              readOnly={isBusy || isConnected}
              type="text"
              value={ipValue}
            />
            {isFormatError && (
              <p className={styles.error} id="ip-input-error" role="alert">
                {t.invalid_ip_format}
              </p>
            )}
            {ipValue.startsWith('169.254.') && !isConnected && <p className={styles.warning}>{t.ip_169254_hint}</p>}
          </>
        )}
        <TestInfo
          connectionCountDown={countDownDisplay}
          firmwareVersion={device?.version}
          isCameraSlow={isCameraSlow}
          testState={testState}
        />
        {isConnected && !isPromark && <AccountCard />}
        {isConnectionFailed && (
          <HelpCard
            canTestWithHotspot={!isUsb}
            model={model}
            showLocalNetworkHint={testState === TestState.IP_UNREACHABLE && Boolean(os.isMacOS15OrLater)}
          />
        )}
        {isPromark && <Hint message={t.promark_hint} />}
      </div>
    </SetupPageLayout>
  );
};

export default ConnectMachineIp;
