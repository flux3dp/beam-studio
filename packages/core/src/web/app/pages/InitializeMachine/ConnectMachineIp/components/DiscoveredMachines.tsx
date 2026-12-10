import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import classNames from 'classnames';

import { promarkModels } from '@core/app/actions/beambox/constant';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workAreaSet } from '@core/app/constants/workarea-constants';
import { discoverManager } from '@core/helpers/api/discover';
import checkIPFormat from '@core/helpers/check-ip-format';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './Cards.module.scss';

interface DiscoveredMachinesProps {
  /**
   * The first-run machine picker: only machines whose model has a known work area, a list capped in
   * height, and rows that say picking one tests the connection.
   */
  inModelPicker?: boolean;
  /** Called with the number of machines listed whenever it changes, so the page can adapt around it */
  onCountChange?: (count: number) => void;
  /** The focused row disappeared and there is no other row to move to */
  onFocusLost?: () => void;
  onSelect: (device: IDeviceInfo) => void;
}

/**
 * Keeps the order in which machines were first seen, one row per machine: discovery reports on a timer
 * and in no particular order, so rows must not jump around under the pointer.
 */
const mergeStable = (prev: IDeviceInfo[], found: IDeviceInfo[]): IDeviceInfo[] => {
  const byUuid = new Map<string, IDeviceInfo>();

  found.forEach((device) => {
    if (!byUuid.has(device.uuid)) byUuid.set(device.uuid, device);
  });

  const kept = prev.filter(({ uuid }) => byUuid.has(uuid)).map(({ uuid }) => byUuid.get(uuid)!);
  const keptUuids = new Set(kept.map(({ uuid }) => uuid));

  return [...kept, ...[...byUuid.values()].filter(({ uuid }) => !keptUuids.has(uuid))];
};

const toKey = (list: IDeviceInfo[]) => list.map(({ ipaddr, name, uuid }) => `${uuid}|${name}|${ipaddr}`).join();

/**
 * Machines the app has already found by itself. Picking one saves reading the address off the panel
 * and typing it; the address field stays as the way in when nothing is found (another subnet, or the
 * web build before it knows a machine to ask).
 */
const DiscoveredMachines = ({
  inModelPicker = false,
  onCountChange,
  onFocusLost,
  onSelect,
}: DiscoveredMachinesProps): React.ReactNode => {
  const t = useI18n().initialize.connect_machine_ip;
  const [devices, setDevices] = useState<IDeviceInfo[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const shownDevices = useRef<IDeviceInfo[]>([]);
  // the machine whose row last had focus, so focus can move on when that machine disappears
  const focusedUuid = useRef<null | string>(null);

  useEffect(
    () =>
      discoverManager.register(inModelPicker ? 'select-machine-model-list' : 'connect-machine-ip-list', (found) => {
        const usable = found.filter(
          ({ ipaddr, model }) =>
            !promarkModels.has(model) &&
            checkIPFormat(ipaddr) &&
            (!inModelPicker || workAreaSet.has(model as WorkAreaModel)),
        );

        // Only re-render when the list actually changed
        setDevices((prev) => {
          const next = mergeStable(prev, usable);

          return toKey(prev) === toKey(next) ? prev : next;
        });
      }),
    [inModelPicker],
  );

  useEffect(() => onCountChange?.(devices.length), [devices.length, onCountChange]);

  // Updates must not move focus, except away from a row that is gone: to the next row, else the previous
  useLayoutEffect(() => {
    const previous = shownDevices.current;
    const lostUuid = focusedUuid.current;

    shownDevices.current = devices;

    if (!lostUuid || devices.some(({ uuid }) => uuid === lostUuid)) return;

    focusedUuid.current = null;

    // focus already went somewhere else on purpose
    if (document.activeElement && document.activeElement !== document.body) return;

    const shown = new Set(devices.map(({ uuid }) => uuid));
    const lostIndex = previous.findIndex(({ uuid }) => uuid === lostUuid);
    const target =
      previous.slice(lostIndex + 1).find(({ uuid }) => shown.has(uuid)) ??
      previous
        .slice(0, Math.max(lostIndex, 0))
        .reverse()
        .find(({ uuid }) => shown.has(uuid));

    if (!target) {
      onFocusLost?.();

      return;
    }

    [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-uuid]') ?? [])]
      .find((button) => button.dataset.uuid === target.uuid)
      ?.focus();
  }, [devices, onFocusLost]);

  if (devices.length === 0) return null;

  return (
    <section aria-labelledby="found-machines-title" className={styles.found}>
      <h2 className={styles['found-title']} id="found-machines-title">
        {t.found_machines}
      </h2>
      {inModelPicker && (
        <span className={styles['visually-hidden']} id="found-machines-action">
          {t.test_connection}
        </span>
      )}
      <ul className={classNames(styles['found-list'], { [styles.capped]: inModelPicker })} ref={listRef}>
        {devices.map((device) => (
          <li key={device.uuid}>
            <button
              aria-describedby={inModelPicker ? 'found-machines-action' : undefined}
              className={styles['found-item']}
              data-uuid={device.uuid}
              onClick={() => onSelect(device)}
              onFocus={() => {
                focusedUuid.current = device.uuid;
              }}
              type="button"
            >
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
