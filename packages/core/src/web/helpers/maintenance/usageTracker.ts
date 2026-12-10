import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { useStorageStore } from '@core/app/stores/storageStore';
import { discoverManager } from '@core/helpers/api/discover';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { StorageKey } from '@core/interfaces/IStorage';

import { machineKeyOf, migrateAllRecords, updateMachineLastUsedAt } from './records';
import { observeDiscovery } from './runTracker';

/** Storage keys of this feature that another browser tab of the same origin may change. */
const SHARED_KEYS: StorageKey[] = ['maintenance-records', 'should_remind_maintenance'];

/**
 * Web: another tab committed a maintenance change to localStorage. Refresh this tab's snapshot, so
 * it shows the change and never writes from the old value (Electron tabs get `StorageValueChanged`).
 */
export const syncMaintenanceStorageEvent = (event: StorageEvent): void => {
  if (!event.key || !SHARED_KEYS.includes(event.key as StorageKey)) return;

  try {
    useStorageStore.setState({ [event.key]: event.newValue === null ? undefined : JSON.parse(event.newValue) });
  } catch (error) {
    console.warn('Ignored an unreadable maintenance storage change', error);
  }
};

/**
 * Wires the maintenance usage counter, once per editor lifetime (`beambox-init.ts`, like
 * `alertHelper.registerAlertEvents()`), independent of opening the checklist:
 * - upgrades stored Phase 1 records to v2 once;
 * - lets fresh discovery messages confirm the end of runs this tab started (`runTracker`);
 * - keeps stamping `lastUsedAt` on job starts, for compatibility with Phase 1 readers.
 */
export const registerMaintenanceUsageTracker = (): void => {
  const deviceEventEmitter = eventEmitterFactory.createEventEmitter('device');

  deviceEventEmitter.on(DeviceOperationEvents.JobStarted, (device: IDeviceInfo) => {
    try {
      updateMachineLastUsedAt(machineKeyOf(device));
    } catch (error) {
      console.error('Failed to stamp the maintenance last-used time', error);
    }
  });

  try {
    migrateAllRecords();
  } catch (error) {
    console.error('Failed to upgrade the maintenance records', error);
  }

  discoverManager.register('maintenance-usage', (devices) => devices.forEach(observeDiscovery));

  if (typeof window !== 'undefined') window.addEventListener('storage', syncMaintenanceStorageEvent);
};
