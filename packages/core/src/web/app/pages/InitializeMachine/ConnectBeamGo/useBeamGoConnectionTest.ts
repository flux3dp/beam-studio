import { useCallback, useEffect, useRef, useState } from 'react';

import { discoverManager } from '@core/helpers/api/discover';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/** Seconds to wait for Swiftray's socket, e.g. while Beam Studio is still starting it. */
export const SWIFTRAY_TIMEOUT = 10;
/** Seconds to wait for Swiftray to list a BeamGo after the socket is open. */
export const DISCOVER_TIMEOUT = 30;

/** Why the test stopped: Swiftray unreachable, no BeamGo listed, or listed but connecting failed. */
export type BeamGoFailure = 'connect' | 'not-found' | 'swiftray';

export type BeamGoTest =
  | { countDown: number; step: 'discover' }
  | { device: IDeviceInfo; step: 'completed' }
  | { device: IDeviceInfo; step: 'select' }
  | { device?: IDeviceInfo; failure: BeamGoFailure; step: 'failed' }
  | { step: 'swiftray' };

export const isBeamGoTesting = (test: BeamGoTest): boolean => ['discover', 'select', 'swiftray'].includes(test.step);

const isBeamGo = (device: IDeviceInfo) => device.model === 'fbg1' && device.source === 'swiftray';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * BeamGo is always USB through Swiftray: wait for Swiftray, wait for it to list a BeamGo, then
 * select it. Every failure ends in `failed`, so setup never moves on without a connected BeamGo.
 */
export const useBeamGoConnectionTest = (): { start: () => void; test: BeamGoTest } => {
  const [test, setTest] = useState<BeamGoTest>({ step: 'swiftray' });
  const devicesRef = useRef<IDeviceInfo[]>([]);
  // Bumped by every start and on unmount, so a superseded run stops updating state.
  const runRef = useRef(0);

  useEffect(
    () =>
      discoverManager.register('connect-beamgo', (devices) => {
        devicesRef.current = devices;
      }),
    [],
  );

  const start = useCallback(async () => {
    runRef.current += 1;

    const run = runRef.current;
    const update = (next: BeamGoTest) => run === runRef.current && setTest(next);

    update({ step: 'swiftray' });

    // The socket may still be CONNECTING (or reconnecting) right after Beam Studio starts Swiftray.
    for (let i = 0; swiftrayClient.readyState !== WebSocket.OPEN; i += 1) {
      if (i >= SWIFTRAY_TIMEOUT) return update({ failure: 'swiftray', step: 'failed' });

      await sleep(1000);

      if (run !== runRef.current) return;
    }

    let device: IDeviceInfo | undefined;

    for (let countDown = DISCOVER_TIMEOUT; !(device = devicesRef.current.find(isBeamGo)); countDown -= 1) {
      if (countDown <= 0) return update({ failure: 'not-found', step: 'failed' });

      update({ countDown, step: 'discover' });
      await sleep(1000);

      if (run !== runRef.current) return;
    }

    update({ device, step: 'select' });

    // Silent: this page explains the failure itself instead of the generic connection alert.
    const { success } = await deviceMaster.select(device, { silent: true });

    update(success ? { device, step: 'completed' } : { device, failure: 'connect', step: 'failed' });
  }, []);

  useEffect(() => {
    start();

    return () => {
      runRef.current += 1;
    };
  }, [start]);

  return { start, test };
};
