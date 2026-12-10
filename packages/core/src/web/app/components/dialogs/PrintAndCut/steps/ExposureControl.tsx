import React, { useCallback, useEffect, useRef, useState } from 'react';

import constant, { supportCameraAutoExposureModels } from '@core/app/actions/beambox/constant';
import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import ExposureSlider from '@core/app/components/dialogs/camera/common/ExposureSlider';
import backgroundTasks from '@core/helpers/device/background';
import { getExposureSettings } from '@core/helpers/device/camera/cameraExposure';
import deviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import versionChecker from '@core/helpers/version-checker';
import type { IConfigSetting, IDeviceInfo } from '@core/interfaces/IDevice';

import { usePrintAndCutStore } from '../store';
import { logAlign } from '../utils/align/alignLog';

const topBarEventEmitter = eventEmitterFactory.createEventEmitter('top-bar');

/** Wait until deviceMaster's control socket is connected to the given device. */
const waitForDeviceConnected = async (uuid: string, timeoutMs = 15000): Promise<boolean> => {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    const { currentDevice } = deviceMaster;

    if (currentDevice?.info?.uuid === uuid && currentDevice.control?.isConnected) return true;

    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  return false;
};

/**
 * Whether the device's settings can be read without acquiring it: deviceMaster
 * already holds a connected control socket to it and nothing else is using the
 * machine (a background task mid-work, or a camera preview session). Reading
 * otherwise would mean reconnecting or interrupting, which only Preview and
 * Align may do.
 */
const canReadPassively = (uuid: string): boolean => {
  const { currentDevice } = deviceMaster;

  return (
    currentDevice?.info?.uuid === uuid &&
    Boolean(currentDevice.control?.isConnected) &&
    !backgroundTasks.list().some(({ busy }) => busy) &&
    !previewModeController.isPreviewMode &&
    !previewModeController.isStarting
  );
};

/**
 * Camera exposure controls for the align step, so a failed mark detection can
 * be retried with a different exposure. Never selects or connects a machine:
 * it reads the top-bar selection passively and shows the controls only for an
 * already-connected supported machine (Preview and Align is where a machine
 * is chosen). Reloads after every align run and on device switch.
 */
const ExposureControl = (): React.ReactNode => {
  const isProcessing = usePrintAndCutStore((state) => state.isProcessing);
  const [exposureSetting, setExposureSetting] = useState<IConfigSetting | null>(null);
  const [autoExposure, setAutoExposure] = useState<boolean | null>(null);
  /** Device the shown settings were loaded from */
  const shownUuidRef = useRef<null | string>(null);
  /** Device the settings should belong to; a response for any other device is dropped */
  const targetUuidRef = useRef<null | string>(null);
  const isLoadingRef = useRef(false);
  /** A load requested while another was running, replayed when it ends */
  const pendingLoadRef = useRef<null | { device: IDeviceInfo | null; waitForConnection: boolean }>(null);

  // mirrors PreviewSlider's support gating
  const loadExposureSettings = useCallback(
    async (device: IDeviceInfo | null, waitForConnection = false): Promise<void> => {
      targetUuidRef.current = device?.uuid ?? null;

      // stale controls of another (or no) machine go at once, before any wait
      if (shownUuidRef.current !== targetUuidRef.current) {
        shownUuidRef.current = null;
        setExposureSetting(null);
        setAutoExposure(null);
      }

      if (!device || !constant.fcodeV2Models.has(device.model)) return;

      if (isLoadingRef.current) {
        pendingLoadRef.current = { device, waitForConnection };

        return;
      }

      isLoadingRef.current = true;

      const isStale = () => targetUuidRef.current !== device.uuid;

      try {
        // the selection flow that emitted a switch event is still connecting
        // the device; wait for it instead of connecting ourselves
        if (waitForConnection && !(await waitForDeviceConnected(device.uuid))) return;

        if (isStale() || !canReadPassively(device.uuid)) return;

        // deviceMaster's copy carries the version reported on connection
        const info = deviceMaster.currentDevice!.info;
        const vc = versionChecker(info.version);
        let nextExposureSetting: IConfigSetting | null = null;
        let nextAutoExposure: boolean | null = null;

        if (info.model !== 'fbb2' || vc.meetRequirement('BB2_SEPARATE_EXPOSURE')) {
          try {
            nextExposureSetting = await getExposureSettings();
          } catch (error) {
            console.error('Failed to get camera exposure setting', error);
          }
        }

        if (isStale()) return;

        if (
          supportCameraAutoExposureModels.includes(info.model) &&
          (info.model !== 'fbb2' || vc.meetRequirement('BB2_AUTO_EXPOSURE'))
        ) {
          try {
            await deviceMaster.connectCamera();

            const res = await deviceMaster.getCameraExposureAuto();

            nextAutoExposure = res?.success ? res.data : null;
          } catch (error) {
            console.error('Failed to get camera auto exposure', error);
          }
        }

        // the machine changed while reading: these values belong to the old one
        if (isStale()) return;

        shownUuidRef.current = device.uuid;
        setExposureSetting(nextExposureSetting);
        setAutoExposure(nextAutoExposure);
      } finally {
        isLoadingRef.current = false;

        const pending = pendingLoadRef.current;

        pendingLoadRef.current = null;

        if (pending && pending.device?.uuid === targetUuidRef.current) {
          loadExposureSettings(pending.device, pending.waitForConnection);
        }
      }
    },
    [setAutoExposure, setExposureSetting],
  );

  // reload on device switch — exposure support and settings are per-device
  useEffect(() => {
    const onDeviceSelected = (device: IDeviceInfo | null) => {
      // don't race an ongoing run on the control socket; the load effect
      // below reloads when the run finishes
      if (usePrintAndCutStore.getState().isProcessing) return;

      if (!device || device.uuid !== shownUuidRef.current) loadExposureSettings(device, true);
    };

    topBarEventEmitter.on('SET_SELECTED_DEVICE', onDeviceSelected);

    return () => {
      topBarEventEmitter.removeListener('SET_SELECTED_DEVICE', onDeviceSelected);
    };
  }, [loadExposureSettings]);

  // on mount and after each run — the align flow awaits the preview-mode
  // teardown before flipping isProcessing, so the control socket is free
  useEffect(() => {
    if (isProcessing) return;

    loadExposureSettings(TopBarController.getSelectedDevice());
  }, [isProcessing, loadExposureSettings]);

  // the values in effect for the next run, for the bug report
  useEffect(() => {
    if (exposureSetting) logAlign('exposure', { auto: autoExposure, value: exposureSetting.value });
  }, [autoExposure, exposureSetting]);

  if (isProcessing || !exposureSetting) return null;

  return (
    <ExposureSlider
      autoExposure={autoExposure}
      exposureSetting={exposureSetting}
      setAutoExposure={setAutoExposure}
      setExposureSetting={setExposureSetting}
    />
  );
};

export default ExposureControl;
