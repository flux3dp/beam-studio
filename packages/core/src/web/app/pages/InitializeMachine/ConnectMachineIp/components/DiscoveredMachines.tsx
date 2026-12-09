import React, { useEffect, useState } from 'react';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { discoverManager } from '@core/helpers/api/discover';
import checkIPFormat from '@core/helpers/check-ip-format';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './Cards.module.scss';

interface DiscoveredMachinesProps {
  onSelect: (device: IDeviceInfo) => void;
}

/**
 * Machines the app has already found by itself. Picking one saves reading the address off the panel
 * and typing it; the address field stays as the way in when nothing is found (another subnet, or the
 * web build before it knows a machine to ask).
 */
const DiscoveredMachines = ({ onSelect }: DiscoveredMachinesProps): React.ReactNode => {
  const t = useI18n().initialize.connect_machine_ip;
  const [devices, setDevices] = useState<IDeviceInfo[]>([]);

  useEffect(
    () =>
      discoverManager.register('connect-machine-ip-list', (found) => {
        const usable = found.filter(({ ipaddr, model }) => !promarkModels.has(model) && checkIPFormat(ipaddr));

        // Discovery reports on a timer: only re-render when the list actually changed
        setDevices((prev) => {
          const toKey = (list: IDeviceInfo[]) =>
            list.map(({ ipaddr, name, uuid }) => `${uuid}|${name}|${ipaddr}`).join();

          return toKey(prev) === toKey(usable) ? prev : usable;
        });
      }),
    [],
  );

  if (devices.length === 0) return null;

  return (
    <section aria-labelledby="found-machines-title" className={styles.found}>
      <h2 className={styles['found-title']} id="found-machines-title">
        {t.found_machines}
      </h2>
      <ul className={styles['found-list']}>
        {devices.map((device) => (
          <li key={device.uuid}>
            <button className={styles['found-item']} onClick={() => onSelect(device)} type="button">
              <span className={styles['found-name']}>{device.name}</span>
              <span className={styles['found-ip']}>{device.ipaddr}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default DiscoveredMachines;
