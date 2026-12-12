import React, { useEffect, useMemo, useRef } from 'react';

import { Button, Modal, Spin } from 'antd';
import classNames from 'classnames';

import alertCaller from '@core/app/actions/alert-caller';
import { promarkModels } from '@core/app/actions/beambox/constant';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import MachineModelIcon, { GenericMachineIcon } from '@core/app/components/common/MachineModelIcon';
import { DEVICE_PICKER_EXITED, type DevicePickerResult } from '@core/app/constants/connection-constants';
import ConnectionTypeIcons from '@core/app/icons/connection-type/ConnectionTypeIcons';
import { openMachineSetup } from '@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup';
import { openMachines } from '@core/app/pages/Machines/openMachines';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { SEND_DEVICES_INTERVAL } from '@core/helpers/api/discover';
import { getDeviceIdentityParts, getDeviceTransport, getFirmwareLabel } from '@core/helpers/device/deviceIdentity';
import { getMachineStatusColor, getMachineStatusText } from '@core/helpers/device/machineStatus';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import toHtmlLang from '@core/helpers/toHtmlLang';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import os from '@core/implementations/os';
import type { AlertButton } from '@core/interfaces/IAlert';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import badge from '../monitor/MachineStatusBadge.module.scss';

import styles from './DeviceSelector.module.scss';

interface Props {
  onClose: () => void;
  onSelect: (device: DevicePickerResult) => void;
}

const DeviceSelector = ({ onClose, onSelect }: Props): React.JSX.Element => {
  const lang = useI18n();
  const locale = toHtmlLang(i18n.getActiveLang());
  const percent = useMemo(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 0 }),
    [locale],
  );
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
            // like the footer: the flow waiting for a machine ends, and setup opens over the editor
            onClick: () => {
              exitPicker();
              openMachineSetup();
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
          caption: lang.message.unable_to_find_machine,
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

  const documentWorkarea = useDocumentStore((state) => state.workarea);
  // a USB-only Promark document has no network machine to troubleshoot
  const showConnectionHelp = !(promarkModels as ReadonlySet<string>).has(documentWorkarea);

  // leaving through the footer ends the flow that opened the picker and keeps the current selection
  const exitPicker = () => {
    clearTimeout(timeout.current);
    onSelect(DEVICE_PICKER_EXITED);
    onClose();
  };

  const handleConnectionHelp = () => {
    exitPicker();
    showConnectionIssueGuide(useDocumentStore.getState().workarea);
  };

  const handleMachineSetup = () => {
    exitPicker();
    openMachineSetup();
  };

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
          progress = `${percent.format(device.st_prog * 100)}%`;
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
              {/* the model's silhouette tells a beamo from a HEXA before the name is read */}
              <MachineModelIcon
                className={styles['model-icon']}
                fallback={<GenericMachineIcon className={styles['model-icon']} />}
                model={device.model}
              />
              <span className={styles.details}>
                <span className={styles.line}>
                  <span className={styles.name}>{device.name}</span>
                  <span className={classNames(badge.status, badge[statusColor])}>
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
              </span>
            </button>
          </li>
        );
      })
    ) : (
      <li className={styles.empty}>
        <div aria-live="polite" className={styles.searching} role="status">
          <Spin aria-hidden />
          <span>{lang.device_selection.searching}</span>
        </div>
      </li>
    );

  return (
    <Modal
      centered
      footer={null}
      // close button, Esc and mask click: end the flow that asked for a machine, never fall back to the old one
      onCancel={() => {
        onSelect(null);
        onClose();
      }}
      open
      title={
        isWeb() ? (
          lang.topbar.select_machine
        ) : (
          <div className={styles.heading}>
            {lang.topbar.select_machine}
            <Button
              onClick={() => {
                exitPicker();
                openMachines();
              }}
              size="small"
              type="link"
            >
              {lang.device_selection.machine_list}
            </Button>
          </div>
        )
      }
      width={415}
    >
      <div className={styles['device-list']}>
        <ul>{list}</ul>
      </div>
      <div className={classNames(styles.footer, { [styles['setup-only']]: !showConnectionHelp })}>
        {showConnectionHelp && (
          <Button onClick={handleConnectionHelp} type="link">
            {lang.device_selection.cant_find_machine}
          </Button>
        )}
        <Button onClick={handleMachineSetup} type="link">
          {lang.topbar.menu.add_new_machine}
        </Button>
      </div>
    </Modal>
  );
};

export default DeviceSelector;
