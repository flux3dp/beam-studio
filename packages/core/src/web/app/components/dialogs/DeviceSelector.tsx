import React, { useEffect, useMemo, useRef } from 'react';

import { LoadingOutlined } from '@ant-design/icons';
import { Modal, Spin } from 'antd';
import classNames from 'classnames';

import alertCaller from '@core/app/actions/alert-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import ConnectionTypeIcons from '@core/app/icons/connection-type/ConnectionTypeIcons';
import { SEND_DEVICES_INTERVAL } from '@core/helpers/api/discover';
import { getDeviceIdentityParts, getDeviceTransport, getFirmwareLabel } from '@core/helpers/device/deviceIdentity';
import { getMachineStatusColor, getMachineStatusText } from '@core/helpers/device/machineStatus';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { hashMap } from '@core/helpers/hashHelper';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import os from '@core/implementations/os';
import type { AlertButton } from '@core/interfaces/IAlert';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './DeviceSelector.module.scss';

interface Props {
  onClose: () => void;
  onSelect: (device: IDeviceInfo | null) => void;
}

const DeviceSelector = ({ onClose, onSelect }: Props): React.JSX.Element => {
  const lang = useI18n();
  const selectedDevice = TopBarController.getSelectedDevice();
  const selectedKey = selectedDevice?.serial;
  const devices = useDeviceList('device-selector', {
    // Re-render on live status/progress/connection changes, not just roster changes.
    signature: (device) =>
      `${device.serial}|${device.uuid}|${device.name}|${device.st_id}|${device.st_prog}|${device.ipaddr}|${device.model}|${device.version}`,
  });

  // Selected machine first, then alphabetical; recomputed only when devices or selection change.
  const deviceList = useMemo(
    () =>
      [...devices].sort((deviceA, deviceB) => {
        if (deviceA.serial === selectedKey && deviceB.serial !== selectedKey) {
          return -1;
        }

        if (deviceA.serial !== selectedKey && deviceB.serial === selectedKey) {
          return 1;
        }

        return deviceA.name.localeCompare(deviceB.name);
      }),
    [devices, selectedKey],
  );

  const timeout = useRef<NodeJS.Timeout | undefined>(undefined);

  useEffect(() => {
    if (deviceList.length === 0) {
      const { lang } = i18n;

      timeout.current = setTimeout(() => {
        let message = lang.device_selection.no_device;
        const buttons: AlertButton[] = [
          {
            label: lang.topbar.menu.add_new_machine,
            onClick: async () => {
              onSelect(null);
              onClose();

              if (await toggleUnsavedChangedDialog()) {
                window.location.hash = hashMap.machineSetup;
              }
            },
            type: 'primary',
          },
          {
            label: lang.global.cancel,
          },
        ];

        if (os.isMacOS15OrLater) {
          message = `${message}<br><br>${lang.device_selection.macos_15_local_network_permission}`;
          buttons.push({
            isLeft: true,
            label: lang.device_selection.go_to_settings,
            onClick: () => browser.open('x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork'),
          });
        }

        alertCaller.popUp({
          buttonLabels: [lang.topbar.menu.add_new_machine],
          buttons,
          caption: lang.alert.oops,
          message,
          onCancel: () => {
            onSelect(null);
            onClose();
          },
        });
      }, SEND_DEVICES_INTERVAL * 3);
    } else {
      clearTimeout(timeout.current);
    }

    return () => clearTimeout(timeout.current);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [deviceList.length]);

  const list =
    deviceList.length > 0 ? (
      deviceList.map((device: IDeviceInfo) => {
        const statusText = getMachineStatusText(device.st_id, lang);
        const statusColor = getMachineStatusColor(device.st_id);
        const transport = getDeviceTransport(device);
        const Icon = transport ? ConnectionTypeIcons[transport === 'usb' ? 'USB' : 'Wifi'] : null;
        const { address, model } = getDeviceIdentityParts(device, lang);
        const serial = device.serial?.trim();
        const metaParts: Array<{ isAddress?: boolean; key: string; text: string }> = [];
        let progress = '';

        if (device.st_id === 16 && typeof device.st_prog === 'number') {
          progress = `${(device.st_prog * 100).toFixed(1)}%`;
        }

        if (model) metaParts.push({ key: 'model', text: model });

        if (address) metaParts.push({ isAddress: transport === 'network', key: 'address', text: address });

        // without a usable IP the serial number is what tells two machines apart
        if (transport !== 'network' && serial) {
          metaParts.push({ key: 'serial', text: `${lang.device.serial_number} ${serial}` });
        }

        const firmware = getFirmwareLabel(device.version);

        if (firmware) metaParts.push({ key: 'firmware', text: firmware });

        const isSelected = selectedKey === device.serial;
        const statusLabel = progress ? `${statusText} ${progress}` : statusText;
        const ariaLabel = [device.name, statusLabel, metaParts.map(({ text }) => text).join(' · ')]
          .filter(Boolean)
          .join(', ');

        return (
          <li className={classNames({ [styles.selected]: isSelected })} key={device.uuid}>
            <button
              aria-current={isSelected ? 'true' : undefined}
              aria-label={ariaLabel}
              className={styles.row}
              data-testid={device.serial}
              onClick={() => {
                onSelect(device);
                onClose();
              }}
              type="button"
            >
              <span className={styles.line}>
                <span className={styles.name}>{device.name}</span>
                <span className={classNames(styles.status, styles[statusColor])}>
                  {statusText} {progress}
                </span>
                {Icon && (
                  <span aria-hidden className={styles['connection-type']}>
                    <Icon />
                  </span>
                )}
              </span>
              {metaParts.length > 0 && (
                <span className={styles.meta} data-testid="device-meta">
                  {metaParts.map(({ isAddress, key, text }, index) => (
                    <React.Fragment key={key}>
                      {index > 0 && ' · '}
                      <span className={isAddress ? styles.ip : undefined}>{text}</span>
                    </React.Fragment>
                  ))}
                </span>
              )}
            </button>
          </li>
        );
      })
    ) : (
      <Spin className={styles.spinner} indicator={<LoadingOutlined className={styles.icon} spin />} />
    );

  return (
    <Modal
      centered
      closable={false}
      footer={null}
      onCancel={() => {
        onSelect(deviceList.some((device) => device.serial === selectedKey) ? selectedDevice : null);
        onClose();
      }}
      open
      title={lang.topbar.select_machine}
      width={415}
    >
      <div className={styles['device-list']}>
        <ul>{list}</ul>
      </div>
    </Modal>
  );
};

export default DeviceSelector;
