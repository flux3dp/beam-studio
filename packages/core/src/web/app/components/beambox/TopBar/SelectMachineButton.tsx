import React, { use, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getDeviceIdentityParts } from '@core/helpers/device/deviceIdentity';
import getDevice from '@core/helpers/device/get-device';
import { getMachineStatusColor, getMachineStatusText } from '@core/helpers/device/machineStatus';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './SelectMachineButton.module.scss';

/** How long the selected machine may be missing from discovery before the button calls it offline */
export const OFFLINE_AFTER_MS = 15000;
/**
 * The same wait for a machine that discovery had listed and then dropped. Discovery only drops a machine after 15 s
 * of silence (CLEAR_DEVICES_INTERVAL in helpers/api/discover.ts), so this only has to cover a momentary gap in the list
 */
export const OFFLINE_AFTER_DROP_MS = 3000;

// Re-render on live status/progress changes too, like the device picker does
const signature = (device: IDeviceInfo): string =>
  `${device.serial}|${device.uuid}|${device.name}|${device.st_id}|${device.st_prog}|${device.model}|${device.ipaddr}`;

function SelectMachineButton(): React.JSX.Element {
  const isMobile = useIsMobile();
  const i18n = useI18n();
  const progressId = useId();
  const identityId = useId();
  const { selectedDevice } = use(CanvasContext);
  const devices = useDeviceList('select-machine-button', { signature });
  const selectedUuid = selectedDevice?.uuid;
  const liveDevice = useMemo(
    () => (selectedUuid ? devices.find(({ uuid }) => uuid === selectedUuid) : undefined),
    [devices, selectedUuid],
  );
  const isFound = Boolean(liveDevice);
  // the uuid that has been missing for OFFLINE_AFTER_MS, kept per uuid so a new selection starts unknown
  const [offlineUuid, setOfflineUuid] = useState<null | string>(null);
  // the last selected uuid that discovery has listed: when that one goes missing the wait is the short one
  const listedUuid = useRef<null | string>(null);

  useEffect(() => {
    setOfflineUuid(null);

    if (!selectedUuid) return undefined;

    if (isFound) {
      listedUuid.current = selectedUuid;

      return undefined;
    }

    // the wait restarts on mount, on a new selection, and when the machine drops out of the list
    const delay = listedUuid.current === selectedUuid ? OFFLINE_AFTER_DROP_MS : OFFLINE_AFTER_MS;
    const timer = setTimeout(() => setOfflineUuid(selectedUuid), delay);

    return () => clearTimeout(timer);
  }, [selectedUuid, isFound]);

  const isOffline = Boolean(selectedUuid) && !isFound && offlineUuid === selectedUuid;

  const text = useMemo(() => {
    if (isMobile) {
      return '';
    }

    if (selectedDevice) {
      return selectedDevice.name;
    }

    return i18n.topbar.select_machine;
  }, [isMobile, selectedDevice, i18n]);

  const handleClick = useCallback(async () => {
    const { device } = await getDevice(true);

    if (device && device.uuid !== selectedDevice?.uuid) {
      if (previewModeController.isPreviewMode) {
        previewModeController.end();
      } else if (getMouseMode() === 'pre_preview') {
        setMouseMode('select');
      }
    }
  }, [selectedDevice]);

  let ariaLabel = selectedDevice?.name ?? i18n.topbar.select_machine;
  let title = selectedDevice
    ? sprintf(i18n.topbar.current_machine_tooltip, selectedDevice.name)
    : i18n.topbar.select_machine_tooltip;
  let description: string | undefined;
  let dot: React.ReactNode = null;
  let progress: null | string = null;

  if (selectedDevice && liveDevice) {
    const statusText = getMachineStatusText(liveDevice.st_id, i18n);
    const statusColor = getMachineStatusColor(liveDevice.st_id);

    // model and address come from the live (discovered) device, never from the stored selection
    const { address, model } = getDeviceIdentityParts(liveDevice, i18n);
    const identity = [model, address].filter(Boolean).join(' · ');

    ariaLabel = `${selectedDevice.name} · ${statusText}`;
    title = sprintf(i18n.topbar.current_machine_tooltip, [ariaLabel, identity].filter(Boolean).join(' · '));
    description = identity || undefined;
    dot = <span aria-hidden className={classNames(styles.dot, styles[statusColor])} data-testid="machine-status-dot" />;

    if (liveDevice.st_id === 16 && typeof liveDevice.st_prog === 'number') {
      progress = `${Math.floor(liveDevice.st_prog * 100)}%`;
    }
  } else if (selectedDevice && isOffline) {
    ariaLabel = `${selectedDevice.name} · ${i18n.topbar.machine_offline_hint}`;
    title = ariaLabel;
    dot = <span aria-hidden className={classNames(styles.dot, styles.offline)} data-testid="machine-status-dot" />;
  }

  const showProgress = !isMobile && Boolean(progress);
  // aria-describedby outranks aria-description, so while the percentage describes the button the model and
  // address join it through a hidden span
  const describedBy = showProgress ? [progressId, description && identityId].filter(Boolean).join(' ') : undefined;

  return (
    <button
      aria-describedby={describedBy}
      aria-description={showProgress ? undefined : description}
      aria-label={ariaLabel}
      className={styles.button}
      onClick={handleClick}
      title={title}
      type="button"
    >
      <span className={styles['icon-wrap']}>
        <TopBarIcons.SelectMachine />
        {dot}
      </span>
      {!isMobile && (
        <span className={classNames(styles.text, { [styles.dimmed]: isOffline })} data-testid="select-machine">
          {text}
        </span>
      )}
      {showProgress && (
        <span className={styles.progress} data-testid="machine-progress" id={progressId}>
          {progress}
        </span>
      )}
      {showProgress && description && (
        <span hidden id={identityId}>
          {description}
        </span>
      )}
    </button>
  );
}

export default SelectMachineButton;
