import type { KeyboardEventHandler } from 'react';
import React, { useEffect, useMemo, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { adorModels, nxModels } from '@core/app/actions/beambox/constant';
import { registerConnectionIssueGuide } from '@core/app/components/dialogs/ConnectionIssueGuide';
import TestInfo from '@core/app/components/settings/categories/Connection/TestInfo';
import { isTesting, TestState } from '@core/app/constants/connection-test';
import { normalizeIpInput } from '@core/helpers/check-ip-format';
import { hashMap } from '@core/helpers/hashHelper';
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
import SetupGuide from '../Components/SetupGuide';
import SetupPageLayout from '../Components/SetupPageLayout';
import UsbConnectionImage from '../Components/UsbConnectionImage';
import styles from '../ConnectionPage.module.scss';
import { getSetupQuery, useEditorSetupFlow, useSetupNavigate } from '../flow/SetupFlowContext';
import { useInitializeMachineStore } from '../store';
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
const getResumeRoute = (model: string, isUsb: boolean, urlParams: URLSearchParams): string => {
  if (isUsb) return `#/initialize/connect/connect-usb?${new URLSearchParams({ model })}`;

  const resumeParams = new URLSearchParams();

  ['model', 'via', 'wired'].forEach((key) => {
    const value = urlParams.get(key);

    if (value !== null) resumeParams.set(key, value);
  });

  return `#/initialize/connect/connect-machine-ip?${resumeParams}`;
};

const ConnectMachineIp = (): null | React.JSX.Element => {
  const lang = useI18n();
  const t = lang.initialize.connect_machine_ip;
  // Shown over the editor: the verified machine goes to the dialog's review step instead of finishing setup
  const editorFlow = useEditorSetupFlow();
  const navigate = useSetupNavigate();
  const { isAdor, isFound, isNx, isUsb, isWired, model, urlParams, via } = useMemo(() => {
    const urlParams = getSetupQuery(editorFlow);
    const modelValue = urlParams.get('model')!;

    return {
      isAdor: adorModels.has(modelValue),
      // picked from the machines found on the network (first-run picker on the desktop app)
      isFound: urlParams.get('via') === 'found',
      isNx: nxModels.has(modelValue),
      isUsb: urlParams.get('usb') === '1',
      isWired: urlParams.get('wired') === '1',
      model: modelValue,
      urlParams,
      via: urlParams.get('via'),
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);
  // Read once: the store is cleared on leaving, and a reload or deep link has none (then back to the picker)
  const [pickedDevice] = useState(() => (isFound ? useInitializeMachineStore.getState().pickedDevice : null));
  const isMissingPick = isFound && !pickedDevice;
  // over the editor an address typed (or a machine chosen) on this page earlier in the same attempt is still
  // there after going Back from the review: it wins over the machine first picked, which the user moved away from
  const resumedIp = editorFlow?.typedIp || null;
  const [ipValue, setIpValue] = useState(resumedIp ?? pickedDevice?.ipaddr ?? '');
  // Editing the address after a failed test makes it a manual test, open to any machine at that address
  const [isIpEdited, setIsIpEdited] = useState(Boolean(pickedDevice && resumedIp));
  const resumeRoute = useMemo(() => getResumeRoute(model, isUsb, urlParams), [model, isUsb, urlParams]);

  // A picked machine is not a step to resume: its address comes from discovery, not from a guide
  useSaveSetupProgress(isFound ? null : model, resumeRoute, isUsb ? 'usb' : viaConnections[via ?? '']);

  useEffect(() => {
    if (!isFound) return undefined;

    if (isMissingPick) {
      if (editorFlow) navigate(hashMap.machineSetup);
      else window.location.replace(hashMap.machineSetup);
    }

    // the editor's dialog comes back here from its review step; it forgets the pick when it closes
    if (editorFlow) return undefined;

    return () => useInitializeMachineStore.getState().set('pickedDevice', null);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isFound, isMissingPick]);

  const { handleStartTest, handleStopTest, isPromark, onFinish, state } = useConnectionTest(
    model,
    isUsb,
    ipValue,
    setIpValue,
    {
      expectedUuid: pickedDevice && !isIpEdited ? pickedDevice.uuid : undefined,
      ...(editorFlow && {
        // the tab keeps its backend until the machine is confirmed: the web app asks the address itself
        explicitHost: true,
        // a picked machine that is gone from its address is said at once, not after the whole wait
        failOnOtherMachine: true,
        // the camera check selects the machine, which over the editor waits for the explicit switch
        skipCameraTest: true,
      }),
    },
  );
  const { countDownDisplay, device, identityChanged, isCameraSlow, testState } = state;
  // The format error is about the value that was tested; it goes away as soon as that value is edited
  const [testedIp, setTestedIp] = useState('');
  const startTest = () => {
    setTestedIp(ipValue);
    handleStartTest();
  };
  // the machine that answered is not the one picked: testing it again cannot help, choosing again can
  const isPickGone = Boolean(identityChanged) && !isIpEdited;
  const nextButton = useNextButtonConfig({
    canStart: (isUsb || ipValue !== '') && !isPickGone,
    finishLabel: editorFlow ? lang.initialize.next : undefined,
    handleStartTest: startTest,
    handleStopTest,
    isPromark,
    onFinish: editorFlow ? () => device && editorFlow.review(device) : onFinish,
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

  // A machine picked from the found list: fill in its address, then test it once the field holds it.
  // One picked on the machine picker arrives with its address filled in and is tested once.
  const [autoStartIp, setAutoStartIp] = useState<null | string>(resumedIp ? null : (pickedDevice?.ipaddr ?? null));
  const handleSelectFound = ({ ipaddr }: IDeviceInfo) => {
    setIpValue(ipaddr);
    editorFlow?.setTypedIp(ipaddr);
    // a machine chosen here is tested like a typed address, not tied to the one picked earlier
    setIsIpEdited(true);
    setAutoStartIp(ipaddr);
  };

  useEffect(() => {
    if (!autoStartIp || autoStartIp !== ipValue) return;

    setAutoStartIp(null);
    startTest();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [autoStartIp, ipValue]);

  // Link-local addresses are what a direct cable normally gets, so there they are not a warning sign
  // (not for a picked machine: discovery does not say which transport it answered over)
  const showLinkLocalHint = ipValue.startsWith('169.254.') && !isConnected && via !== 'ethernet' && !isFound;

  // A connected Promark still has its laser source and lens parameters to set, so it is not "done" yet.
  // Over the editor the machine is confirmed on the next step.
  const connectedStep = isPromark ? 'promark' : 'done';
  const shownStep = isConnected && !editorFlow ? connectedStep : 'connect';

  const title = (() => {
    if (isConnected && device) return sprintf(t.connected_to, device.name);

    if (isFound) return t.test_connection;

    return isUsb ? t.check_usb : t.enter_ip;
  })();

  if (isMissingPick) return null;

  return (
    <SetupPageLayout
      buttons={[nextButton]}
      hasPromarkStep={isPromark}
      onBack={() => backToGuide(model, via, navigate)}
      // Once the machine is found, the only sensible way forward in setup is to finish; over the editor
      // nothing changes until the machine is confirmed, so leaving stays open
      showExit={!isConnected || Boolean(editorFlow)}
      step={shownStep}
    >
      <SetupGuide
        announceTitle
        media={
          isUsb ? <UsbConnectionImage /> : !isFound && <PanelImage hint={hint} landscape={isAdor} src={imageSrc} />
        }
        title={title}
      >
        {!isUsb && (
          <>
            {!isConnected && !isFound && <p className={styles.lead}>{t.ip_location_hint}</p>}
            <input
              aria-describedby={isFormatError ? 'ip-input-error' : undefined}
              aria-invalid={isFormatError}
              aria-label={t.enter_ip}
              autoFocus
              className={classNames(styles.input, { [styles.invalid]: isFormatError })}
              id="ip-input"
              inputMode="decimal"
              onChange={(e) => {
                const value = normalizeIpInput(e.currentTarget.value);

                setIpValue(value);
                editorFlow?.setTypedIp(value);
                setIsIpEdited(true);
              }}
              onKeyDown={(e) => {
                // in the editor's dialog Escape still reaches the dialog, which closes
                if (!(editorFlow && e.key === 'Escape')) e.stopPropagation();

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
            {isPickGone && (
              <p className={styles.error} role="alert">
                {lang.add_machine.identity_changed}
              </p>
            )}
            {!isBusy && !isConnected && <DiscoveredMachines onSelect={handleSelectFound} />}
          </>
        )}
        <TestInfo
          connectionCountDown={countDownDisplay}
          firmwareVersion={device?.version}
          isCameraSlow={isCameraSlow}
          isUsb={isUsb}
          model={model}
          testState={testState}
        />
        {isConnected && !isPromark && <AccountCard />}
        {isConnectionFailed && (
          <HelpCard
            isDirect={via === 'ethernet'}
            isUsb={isUsb}
            model={model}
            showLocalNetworkHint={testState === TestState.IP_UNREACHABLE && Boolean(os.isMacOS15OrLater)}
            testState={testState}
          />
        )}
        {isPromark && <Hint message={t.promark_hint} />}
      </SetupGuide>
    </SetupPageLayout>
  );
};

export default ConnectMachineIp;
