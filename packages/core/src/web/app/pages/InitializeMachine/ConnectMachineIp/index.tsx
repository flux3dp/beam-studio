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
import type { IDeviceInfo } from '@core/interfaces/IDevice';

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
import type { SetupConnection } from '../utils/setupProgress';
import { useSaveSetupProgress } from '../utils/setupProgress';

import AccountCard from './components/AccountCard';
import DiscoveredMachines from './components/DiscoveredMachines';
import HelpCard from './components/HelpCard';
import Hint from './components/Hint';
import useNextButtonConfig from './components/useNextButtonConfig';
import { useConnectionTest } from './hooks/useConnectionTest';

const viaConnections: Partial<Record<string, SetupConnection>> = {
  ethernet: 'ether2ether',
  'wi-fi': 'wifi',
  wired: 'wired',
};

/**
 * Where setup resumes from this page: the page itself without the typed IP or any test state, or, over USB,
 * the USB guide, so that resuming never starts a test.
 */
const getResumeRoute = (model: string, isUsb: boolean): string => {
  if (isUsb) return `#/initialize/connect/connect-usb?${new URLSearchParams({ model })}`;

  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const resumeParams = new URLSearchParams();

  ['model', 'via', 'wired'].forEach((key) => {
    const value = urlParams.get(key);

    if (value !== null) resumeParams.set(key, value);
  });

  return `#/initialize/connect/connect-machine-ip?${resumeParams}`;
};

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
  const resumeRoute = useMemo(() => getResumeRoute(model, isUsb), [model, isUsb]);

  useSaveSetupProgress(model, resumeRoute, isUsb ? 'usb' : viaConnections[via ?? '']);

  const { handleStartTest, handleStopTest, isPromark, onFinish, state } = useConnectionTest(
    model,
    isUsb,
    ipValue,
    setIpValue,
  );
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
    handleStopTest,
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

  // Enter does what the main button does: test first, finish once connected. It never stops a running test.
  const handleInputKeyDown: KeyboardEventHandler = ({ key }) => {
    if (key === 'Enter' && !isBusy && !nextButton.disabled) nextButton.onClick();
  };

  // A machine picked from the found list: fill in its address, then test it once the field holds it
  const [autoStartIp, setAutoStartIp] = useState<null | string>(null);
  const handleSelectFound = ({ ipaddr }: IDeviceInfo) => {
    setIpValue(ipaddr);
    setAutoStartIp(ipaddr);
  };

  useEffect(() => {
    if (!autoStartIp || autoStartIp !== ipValue) return;

    setAutoStartIp(null);
    startTest();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [autoStartIp, ipValue]);

  // Link-local addresses are what a direct cable normally gets, so there they are not a warning sign
  const showLinkLocalHint = ipValue.startsWith('169.254.') && !isConnected && via !== 'ethernet';

  // A connected Promark still has its laser source and lens parameters to set, so it is not "done" yet
  const connectedStep = isPromark ? 'promark' : 'done';

  const title = (() => {
    if (isConnected && device) return sprintf(t.connected_to, device.name);

    return isUsb ? t.check_usb : t.enter_ip;
  })();

  return (
    <SetupPageLayout
      buttons={[nextButton]}
      hasPromarkStep={isPromark}
      onBack={() => backToGuide(model, via)}
      // Once the machine is found, the only sensible way forward is to finish
      showExit={!isConnected}
      step={isConnected ? connectedStep : 'connect'}
    >
      {isUsb ? <UsbConnectionImage /> : <PanelImage hint={hint} landscape={isAdor} src={imageSrc} />}
      <div className={classNames(styles.text, { [styles.ador]: isAdor })}>
        {/* announces the switch to "Connected to …" once; focus stays where it is */}
        <h1 aria-live="polite" className={styles.title}>
          {title}
        </h1>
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
            {showLinkLocalHint && <p className={styles.warning}>{t.ip_169254_hint}</p>}
            {!isBusy && !isConnected && <DiscoveredMachines onSelect={handleSelectFound} />}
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
            isDirect={via === 'ethernet'}
            isUsb={isUsb}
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
