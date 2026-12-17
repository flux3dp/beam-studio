import { useEffect, useMemo, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { galvoModels, promarkModels } from '@core/app/actions/beambox/constant';
import menuDeviceActions from '@core/app/actions/beambox/menuDeviceActions';
import { isTesting, TestState } from '@core/app/constants/connection-test';
import { discoverManager } from '@core/helpers/api/discover';
import probeMachine from '@core/helpers/api/probeMachine';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import checkIPFormat from '@core/helpers/check-ip-format';
import checkRpiIp from '@core/helpers/check-rpi-ip';
import checkSoftwareForAdor from '@core/helpers/check-software';
import checkCamera from '@core/helpers/device/check-camera';
import deviceMaster from '@core/helpers/device-master';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import versionChecker from '@core/helpers/version-checker';
import type { WebBackendSnapshot } from '@core/helpers/webBackendEndpoint';
import {
  DEFAULT_WEB_BACKEND_PORT,
  restoreWebBackend,
  setRememberedWebBackend,
  snapshotWebBackend,
} from '@core/helpers/webBackendEndpoint';
import network from '@core/implementations/network';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { useInitializeMachineStore } from '../../store';
import { completeSetup, isFirstRun } from '../../utils/exitSetup';
import { CAMERA_SLOW_HINT_DELAY, MACHINE_CONNECTION_TIMEOUT } from '../constants';
import type { State } from '../state';
import { initialState } from '../state';
import { finishWithDevice } from '../utils/finishWithDevice';

export const useConnectionTest = (
  model: string,
  isUsb: boolean,
  ipValue: string,
  setIpValue: (ip: string) => void,
  {
    discoverId = 'connect-machine-ip',
    expectedUuid,
    explicitHost = false,
    failOnOtherMachine = false,
    skipCameraTest = false,
  }: {
    discoverId?: string;
    /** only this machine completes the test, not another one answering at the same address */
    expectedUuid?: string;
    /**
     * On web, ask the address directly instead of making it the backend address while testing, so the tab
     * keeps its current machine until the user switches (setup over the editor)
     */
    explicitHost?: boolean;
    /** With an expected machine: stop as soon as another machine answers at its address, instead of waiting */
    failOnOtherMachine?: boolean;
    skipCameraTest?: boolean;
  } = {},
) => {
  const lang = useI18n();
  const [state, setState] = useState<State>(initialState);
  const countDown = useRef(0);
  const intervalId = useRef(0);
  const cameraSlowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Identifies the test in progress: stopping it or starting another makes the old one's results stale
  const runId = useRef(0);
  const stopWaitingForDevice = useRef<(() => void) | null>(null);
  const previousWebHost = useRef<null | WebBackendSnapshot>(null);
  const discoveredDevicesRef = useRef(Array.of<IDeviceInfo>());
  // machines reported by the address under test itself (explicitHost on web)
  const probedDevicesRef = useRef(Array.of<IDeviceInfo>());
  const closeProbe = useRef<(() => void) | null>(null);
  const isUnmounted = useIsUnmounted();
  const isFinishing = useRef(false);
  const isPromark = useMemo(() => promarkModels.has(model), [model]);
  const testingIps = isUsb ? ['10.55.0.1', '10.55.0.17'] : [ipValue.trim()];

  useEffect(() => {
    const unregister = discoverManager.register(discoverId, (devices) => {
      discoveredDevicesRef.current = devices;
    });

    return unregister;
  }, [discoverId]);

  const updateTestState = (newState: Partial<State>) => setState((prev) => ({ ...prev, ...newState }));

  const validateIpFormat = () => {
    const isValid = testingIps.every((ip) => checkIPFormat(ip));

    if (!isValid) {
      updateTestState({ testState: TestState.IP_FORMAT_ERROR });
    }

    return isValid;
  };

  const testIpReachability = async (run: number) => {
    updateTestState({ testState: TestState.IP_TESTING });

    for (const [i, ip] of testingIps.entries()) {
      const { error, isExisting } = await network.checkIPExist(ip, 5);

      if (run !== runId.current) return null;

      if (isExisting) {
        return ip;
      }

      console.error(`IP ${ip} is not reachable:`, error);

      if (error || i === testingIps.length - 1) {
        updateTestState({ testState: TestState.IP_UNREACHABLE });
      }
    }

    return null;
  };

  // On web the address under test becomes the backend address, because the machine itself serves the API.
  // Keep what was there before, so a failed or abandoned test does not leave the app pointing at a dead host:
  // the remembered address and this tab's own (pinned) one, which setting the remembered address gives up.
  const setUpLocalStorageIp = (ip: string) => {
    if (isWeb()) {
      previousWebHost.current ??= snapshotWebBackend();
      setRememberedWebBackend({ host: ip, port: DEFAULT_WEB_BACKEND_PORT });
    }
  };

  const restoreLocalStorageIp = () => {
    const previous = previousWebHost.current;

    if (!previous) return;

    previousWebHost.current = null;
    restoreWebBackend(previous);
  };

  const stopProbe = () => {
    closeProbe.current?.();
    closeProbe.current = null;
  };

  // The explicit-host test: each address is asked who it is on a socket of its own
  const startProbe = () => {
    stopProbe();
    probedDevicesRef.current = [];

    const closers = testingIps.map((testingIp) =>
      probeMachine(testingIp, (found) => {
        probedDevicesRef.current = [...probedDevicesRef.current.filter(({ uuid }) => uuid !== found.uuid), found];
      }),
    );

    closeProbe.current = () => closers.forEach((close) => close());
  };

  const testConnection = async (
    predicate: (value: IDeviceInfo, index: number, obj: IDeviceInfo[]) => unknown = ({ ipaddr }) =>
      testingIps.includes(ipaddr),
  ) => {
    countDown.current = MACHINE_CONNECTION_TIMEOUT;

    setState({
      countDownDisplay: countDown.current,
      device: null,
      isCameraSlow: false,
      testState: TestState.CONNECTION_TESTING,
    });

    return new Promise<IDeviceInfo | null>((resolve) => {
      stopWaitingForDevice.current = () => {
        clearInterval(intervalId.current);
        resolve(null);
      };
      intervalId.current = setInterval(() => {
        if (countDown.current > 0) {
          const candidates = [...discoveredDevicesRef.current, ...probedDevicesRef.current];
          const device = candidates.find(predicate);

          // the address answers, but as another machine than the one picked: waiting will not change that
          if (
            !device &&
            failOnOtherMachine &&
            expectedUuid &&
            candidates.some(({ ipaddr, uuid }) => uuid !== expectedUuid && testingIps.includes(ipaddr))
          ) {
            clearInterval(intervalId.current);
            setState((prev) => ({ ...prev, identityChanged: true, testState: TestState.CONNECTION_TEST_FAILED }));
            resolve(null);

            return;
          }

          if (device) {
            if (isWeb() && !versionChecker(device.version).meetRequirement('LATEST_GHOST_FOR_WEB')) {
              alertCaller.popUp({
                buttonLabels: [lang.update.download, lang.update.later],
                callbacks: [() => menuDeviceActions.UPDATE_FIRMWARE(device), () => {}],
                message: sprintf(lang.update.firmware.too_old_for_web, device.version),
                primaryButtonIndex: 0,
              });
            }

            setState((prev) => ({ ...prev, device }));
            clearInterval(intervalId.current);
            resolve(device);
          } else {
            countDown.current -= 1;
            setState((prev) => ({
              ...prev,
              countDownDisplay: countDown.current,
              testState: countDown.current > 0 ? TestState.CONNECTION_TESTING : TestState.CONNECTION_TEST_FAILED,
            }));

            if (countDown.current <= 0) {
              clearInterval(intervalId.current);
              resolve(null);
            }
          }
        } else {
          clearInterval(intervalId.current);
          resolve(null);
        }
      }, 1000) as unknown as number;
    });
  };

  const testCamera = async (device: IDeviceInfo) => {
    updateTestState({ isCameraSlow: false, testState: TestState.CAMERA_TESTING });
    // The check has no short timeout of its own; after a while, say that it does not block finishing
    cameraSlowTimer.current = setTimeout(() => updateTestState({ isCameraSlow: true }), CAMERA_SLOW_HINT_DELAY * 1000);

    // the page shows the camera check itself: no global connecting overlay over its list
    const { success } = await checkCamera(device, { showProgress: false });

    clearTimeout(cameraSlowTimer.current);

    // Setup can be finished while the camera check is still running; don't alert on the next page
    if (isUnmounted.current || isFinishing.current) return;

    if (success) {
      updateTestState({ testState: TestState.TEST_COMPLETED });

      return;
    }

    updateTestState({ testState: TestState.CAMERA_TEST_FAILED });
    alertCaller.popUp({
      caption: lang.initialize.connect_machine_ip.check_camera,
      message: isPromark ? lang.web_cam.no_device : lang.topbar.alerts.fail_to_connect_with_camera,
      messageIcon: 'warning',
    });
  };

  const checkSwiftrayConnection = () => {
    const { readyState } = swiftrayClient;

    updateTestState({ testState: TestState.IP_TESTING });

    if (readyState === WebSocket.OPEN) {
      return true;
    }

    if (readyState === WebSocket.CLOSED) {
      updateTestState({ testState: TestState.IP_UNREACHABLE });
      alertCaller.popUp({
        caption: lang.initialize.connect_machine_ip.check_swiftray_connection,
        message: lang.initialize.connect_machine_ip.alert.swiftray_connection_error,
        messageIcon: 'warning',
      });
    }

    return false;
  };

  const handleStartTestForPromark = async () => {
    if (!checkSwiftrayConnection()) {
      return;
    }

    runId.current += 1;

    const run = runId.current;
    const device = await testConnection((device) => device.model === model);

    if (run !== runId.current) return;

    if (!device) {
      alertCaller.popUp({
        caption: lang.initialize.connect_machine_ip.check_connection,
        message: lang.message.unknown_device,
        messageIcon: 'warning',
      });

      return;
    }

    // for correctly select promark device serial
    const res = await deviceMaster.select(device);

    if (!res.success) {
      updateTestState({ testState: TestState.CONNECTION_TEST_FAILED });

      return;
    }

    if (skipCameraTest) {
      updateTestState({ testState: TestState.TEST_COMPLETED });

      return;
    }

    await testCamera(device);
  };

  const handleStartTest = async () => {
    if (galvoModels.has(model)) {
      handleStartTestForPromark();

      return;
    }

    const { testState } = state;

    if (isTesting(testState)) {
      return;
    }

    setState((prev) => ({ ...prev, device: null, ...(failOnOtherMachine && { identityChanged: false }) }));

    if (!validateIpFormat()) {
      return;
    }

    runId.current += 1;

    const run = runId.current;
    const ip = await testIpReachability(run);

    if (!ip) {
      return;
    }

    if (explicitHost && isWeb()) {
      startProbe();
    } else {
      setUpLocalStorageIp(ip);
      testingIps.forEach((testingIp) => discoverManager.poke(testingIp));
    }

    const device = await testConnection(
      expectedUuid ? ({ ipaddr, uuid }) => uuid === expectedUuid && testingIps.includes(ipaddr) : undefined,
    );

    if (run !== runId.current) return;

    // the answer is in (or never came): the address has nothing more to tell
    stopProbe();

    if (!device) {
      restoreLocalStorageIp();

      return;
    }

    // The machine answered at this address: it stays
    previousWebHost.current = null;

    if (!checkSoftwareForAdor(device)) {
      setIpValue('');
      setState((prev) => ({ ...prev, device: null, testState: TestState.NONE }));

      return;
    }

    if (skipCameraTest) {
      updateTestState({ testState: TestState.TEST_COMPLETED });

      return;
    }

    await testCamera(device);
  };

  /** Stop looking for the machine, e.g. after noticing a typo. Once the machine answered there is nothing to stop. */
  const handleStopTest = () => {
    const { testState } = state;

    if (testState !== TestState.IP_TESTING && testState !== TestState.CONNECTION_TESTING) return;

    runId.current += 1;
    stopWaitingForDevice.current?.();
    stopWaitingForDevice.current = null;
    stopProbe();
    restoreLocalStorageIp();
    setState(initialState);
  };

  const onFinish = async () => {
    const { device } = state;

    if (!device) return;

    // Storing the device ends first run, so read it before
    const wasFirstRun = isFirstRun();

    isFinishing.current = true;
    await finishWithDevice(device);

    if (isPromark) {
      // its settings pages finish setup after the device is stored, so they need the value read here
      useInitializeMachineStore.getState().set('wasFirstRun', wasFirstRun);
      window.location.hash = '#/initialize/connect/promark/select-laser-source';

      return;
    }

    completeSetup(wasFirstRun);
  };

  useEffect(() => {
    if (isUsb) {
      handleStartTest();
    } else {
      checkRpiIp().then((ip) => ip && setIpValue(ip));
    }

    return () => {
      // a check still running answers to nobody: it must not start the next stage after the page is gone
      runId.current += 1;
      clearInterval(intervalId.current);
      clearTimeout(cameraSlowTimer.current);
      // Left the page in the middle of a test
      stopProbe();
      restoreLocalStorageIp();
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isUsb]);

  return { handleStartTest, handleStopTest, isPromark, onFinish, state };
};
